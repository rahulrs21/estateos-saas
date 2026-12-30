import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 9 D2: commission (docs/DEALS_PLAN.md). The sums are tested in tests/commission.test.ts; these cases prove who
// the database shows an amount to, who it lets change one, and that a fee and its shares always change together.
const uuid = value => String(value).replaceAll("-", "").toLowerCase();
const NOBODY = "00000000-0000-0000-0000-000000000000";

export function registerCommissionCases({ sdk, forbidden, dc }) {
  describe("Phase 9 deals: commission", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const admin = async (query, variables = {}) => (await dc.executeGraphql(query, { variables })).data;
    const as = (actorUid, organizationId = f.orgA) => ({ organizationId, actorUid });
    const owner = as("owner-a"), agent = as("agent-a"), manager = as("manager-a"), colleague = as("shared-agent"), ownerB = as("owner-b", f.orgB);
    const adminOnly = /DEAL_ADMIN_REQUIRED/, stale = /DEAL_FEE_CHANGED/, paidFirst = /DEAL_SHARE_PAID/;
    const others = [agent, manager, colleague, as("owner-b"), as("owner-a", f.orgB)];

    const newDeal = async (changes = {}, organizationId = f.orgA) => {
      const id = randomUUID(), leadId = randomUUID(), member = organizationId === f.orgA ? "owner-a" : "owner-b";
      await admin("mutation ($data: Lead_Data!) { lead_insert(data: $data) }", { data: { organizationId, id: leadId, fullName: "Fee Client", status: "NEGOTIATION", createdByUid: member, updatedByUid: member } });
      const responsible = organizationId === f.orgA ? f.memberAgentA : (await admin("query ($o: UUID!) { memberships(where: {organizationId: {eq: $o}, userProfileUid: {eq: \"owner-b\"}}) {id} }", { o: organizationId })).memberships[0].id;
      await admin("mutation ($data: Deal_Data!) { deal_insert(data: $data) }", { data: { organizationId, id, leadId, dealType: "READY_SALE", propertyText: "Marina 1204", priceMinor: "200000000", responsibleMembershipId: responsible, createdByUid: member, updatedByUid: member, ...changes } });
      return id;
    };
    const share = (n, membershipId, bps, amount) => ({ [`share${n}`]: true, [`member${n}`]: membershipId, [`bps${n}`]: bps, [`amount${n}`]: String(amount) });
    // The plan's example: 2% of AED 2,000,000, a partner with 25%, an agent with 50%.
    const terms = { payer: "BUYER", rateBps: 200, baseMinor: "200000000", amountMinor: "4000000", vatBps: 500, vatMinor: "200000", partnerName: "Partner Realty", partnerBps: 2500, partnerMinor: "1000000", agentsMinor: "1500000", agencyMinor: "1500000", memberIds: [f.memberAgentA], ...share(1, f.memberAgentA, 5000, 1500000), metadata: { change: "CREATED" } };
    const addFee = async (dealId, who = owner, changes = {}) => { const id = randomUUID(); await server(sdk.createDealFee, { ...who, dealId, id, dealRevision: 1, ...terms, ...changes }); return id; };
    const fees = async (dealId, who = owner) => (await server(sdk.dealFees, { ...who, dealId })).fees;
    const status = (dealId, id, revision, to, changes = {}) => server(sdk.setDealFeeStatus, { ...owner, dealId, id, revision, status: to, shareStatus: to === "RECEIVED" ? "DUE" : "NOT_DUE", metadata: { change: "STATUS", to }, receivedOn: to === "RECEIVED" ? "2026-12-20" : null, ...changes });
    const pay = (dealId, feeId, feeRevision, id, changes = {}) => server(sdk.setDealShareStatus, { ...owner, dealId, feeId, feeRevision, id, from: "DUE", to: "PAID", paidOn: "2026-12-22", metadata: { change: "SHARE" }, ...changes });
    const changesOf = async dealId => (await server(sdk.dealFees, { ...owner, dealId })).changes.map(row => row.metadata.change);

    it("members can never call these operations themselves", async () => {
      const dealId = await newDeal(), id = await addFee(dealId);
      await forbidden(sdk.dealFees, "owner-a", { ...owner, dealId });
      await forbidden(sdk.myDealShares, "agent-a", { ...agent, dealId });
      await forbidden(sdk.financeFees, "owner-a", { ...owner, everyoneIn: f.orgA });
      await forbidden(sdk.financeTotals, "owner-a", { ...owner, everyoneIn: f.orgA });
      await forbidden(sdk.myShares, "agent-a", agent);
      await forbidden(sdk.commissionSetup, "owner-a", owner);
      await forbidden(sdk.createDealFee, "owner-a", { ...owner, dealId, id: randomUUID(), dealRevision: 1, ...terms });
      await forbidden(sdk.setDealFeeStatus, "owner-a", { ...owner, dealId, id, revision: 1, status: "RECEIVED", shareStatus: "DUE", metadata: {} });
      await forbidden(sdk.saveCommissionSettings, "owner-a", { ...owner, vatRegistered: false });
      await forbidden(sdk.saveAgentCommission, "owner-a", { ...owner, membershipId: f.memberAgentA, shareBps: 1, keep: true });
    });

    it("an owner records a fee with its shares, and the change is kept in the audit log, not in the deal's history", async () => {
      const dealId = await newDeal(), id = await addFee(dealId), [fee] = await fees(dealId);
      assert.deepEqual([uuid(fee.id), fee.status, String(fee.amountMinor), String(fee.vatMinor), String(fee.partnerMinor), String(fee.agencyMinor)], [uuid(id), "EXPECTED", "4000000", "200000", "1000000", "1500000"]);
      assert.deepEqual(fee.shares.map(row => [uuid(row.membershipId), row.shareBps, String(row.amountMinor), row.status]), [[uuid(f.memberAgentA), 5000, "1500000", "NOT_DUE"]]);
      assert.deepEqual(await changesOf(dealId), ["CREATED"]);
      const { deal } = await server(sdk.getDeal, { ...agent, id: dealId });
      assert.equal(deal.events.length, 0); assert.doesNotMatch(JSON.stringify(deal), /"(4000000|1500000|1000000)"|Partner Realty|dealFee/);
    });

    it("agents, managers and other companies can neither read nor change a fee", async () => {
      const dealId = await newDeal(), id = await addFee(dealId), [fee] = await fees(dealId);
      for (const who of others) {
        await assert.rejects(() => fees(dealId, who), adminOnly);
        await assert.rejects(() => server(sdk.financeFees, { ...who, everyoneIn: who.organizationId }), adminOnly);
        await assert.rejects(() => server(sdk.financeTotals, { ...who, everyoneIn: who.organizationId }), adminOnly);
        await assert.rejects(() => server(sdk.commissionSetup, who), adminOnly);
        await assert.rejects(() => addFee(dealId, who), adminOnly);
        await assert.rejects(() => server(sdk.updateDealFee, { ...who, dealId, id, revision: 1, dealRevision: 1, ...terms }), adminOnly);
        await assert.rejects(() => server(sdk.removeDealFee, { ...who, dealId, id, revision: 1, metadata: {} }), adminOnly);
        await assert.rejects(() => status(dealId, id, 1, "RECEIVED", who), adminOnly);
        await assert.rejects(() => pay(dealId, id, 1, fee.shares[0].id, who), adminOnly);
        await assert.rejects(() => server(sdk.saveCommissionSettings, { ...who, vatRegistered: false }), adminOnly);
        await assert.rejects(() => server(sdk.saveAgentCommission, { ...who, membershipId: f.memberAgentA, shareBps: 9000, keep: true }), adminOnly);
      }
      // Another company's own owner, naming this company's records.
      const seen = await server(sdk.dealFees, { ...ownerB, dealId });
      assert.deepEqual([seen.deal, seen.fees, seen.changes], [null, [], []]);
      await assert.rejects(() => addFee(dealId, ownerB), /DEAL_CHANGED_RELOAD/);
      await assert.rejects(() => server(sdk.setDealFeeStatus, { ...ownerB, dealId, id, revision: 1, status: "RECEIVED", shareStatus: "DUE", metadata: {} }), stale);
      await assert.rejects(() => server(sdk.removeDealFee, { ...ownerB, dealId, id, revision: 1, metadata: {} }), stale);
      assert.deepEqual((await fees(dealId)).map(row => [row.status, row.revision]), [["EXPECTED", 1]]);
    });

    it("an agent reads the amount and status of their own shares and nothing else", async () => {
      const dealId = await newDeal();
      await addFee(dealId, owner, { memberIds: [f.memberAgentA, f.memberSharedA], ...share(1, f.memberAgentA, 3000, 900000), ...share(2, f.memberSharedA, 2000, 600000) });
      const mine = (await server(sdk.myDealShares, { ...agent, dealId })).shares, theirs = (await server(sdk.myDealShares, { ...colleague, dealId })).shares;
      assert.deepEqual([mine.length, String(mine[0].amountMinor), Object.keys(mine[0]).sort().join()], [1, "900000", "amountMinor,id,paidOn,status"]);
      assert.deepEqual(theirs.map(row => String(row.amountMinor)), ["600000"]);
      assert.deepEqual((await server(sdk.myDealShares, { ...manager, dealId })).shares, []); assert.deepEqual((await server(sdk.myDealShares, { ...ownerB, dealId })).shares, []);
      const page = await server(sdk.myShares, { ...agent, limit: 100 }), here = page.shares.filter(row => uuid(row.deal.id) === uuid(dealId));
      assert.deepEqual(here.map(row => String(row.amountMinor)), ["900000"]); assert.doesNotMatch(JSON.stringify(page), /"(600000|4000000)"|priceMinor|shareBps/);
      assert.equal(page.totals.reduce((sum, row) => sum + row.count, 0), page.shares.length);
      await assert.rejects(() => server(sdk.myShares, as("agent-a", f.orgB)), /ACTIVE_MEMBERSHIP_REQUIRED/);
    });

    it("a share lets a colleague read the deal, and still not change it", async () => {
      const dealId = await newDeal(), open = async () => (await server(sdk.getDeal, { ...colleague, id: dealId })).deal;
      assert.equal(await open(), null);
      const id = await addFee(dealId, owner, { memberIds: [f.memberSharedA], ...share(1, f.memberSharedA, 5000, 1500000) });
      assert.equal(uuid((await open()).id), uuid(dealId));
      assert.ok((await server(sdk.listDeals, { ...colleague, limit: 100 })).deals.some(row => uuid(row.id) === uuid(dealId)));
      await assert.rejects(() => server(sdk.addDealNote, { ...colleague, id: dealId, note: "x" }), /DEAL_NOT_FOUND/);
      await assert.rejects(() => server(sdk.updateDealTerms, { ...colleague, id: dealId, revision: 1, dealType: "READY_SALE", propertyText: "X", priceMinor: "1", metadata: {} }), /DEAL_NOT_FOUND/);
      await server(sdk.removeDealFee, { ...owner, dealId, id, revision: 1, metadata: { change: "REMOVED" } });
      assert.equal(await open(), null);
    });

    it("a fee needs the price the server read, active members of the company, and a free place", async () => {
      const dealId = await newDeal();
      await assert.rejects(() => addFee(dealId, owner, { dealRevision: 2 }), /DEAL_CHANGED_RELOAD/);
      await assert.rejects(() => addFee(dealId, owner, { memberIds: [f.memberOwnerB], ...share(1, f.memberOwnerB, 5000, 1) }), /DEAL_AGENT_INVALID/);
      await assert.rejects(() => addFee(dealId, owner, { memberIds: [f.memberAgentA, f.memberAgentA], ...share(2, f.memberAgentA, 100, 1) }), /DEAL_AGENT_INVALID/);
      assert.deepEqual(await fees(dealId), []);
      for (let n = 0; n < 6; n++) await addFee(dealId);
      await assert.rejects(() => addFee(dealId), /DEAL_FEE_LIMIT/);
    });

    it("changing a fee replaces its shares, and an old page cannot overwrite a newer one", async () => {
      const dealId = await newDeal(), id = await addFee(dealId);
      const next = { ...owner, dealId, id, revision: 1, dealRevision: 1, ...terms, payer: "SELLER", memberIds: [f.memberSharedA], ...share(1, f.memberSharedA, 4000, 1200000), agentsMinor: "1200000", agencyMinor: "1800000", metadata: { change: "UPDATED", reason: "New split" } };
      await server(sdk.updateDealFee, next);
      const [fee] = await fees(dealId);
      assert.deepEqual([fee.payer, fee.revision, fee.shares.map(row => uuid(row.membershipId)).join()], ["SELLER", 2, uuid(f.memberSharedA)]);
      await assert.rejects(() => server(sdk.updateDealFee, next), stale);
      assert.deepEqual(await changesOf(dealId), ["UPDATED", "CREATED"]);
    });

    it("shares become due with the fee, are paid once, and hold the fee still while paid", async () => {
      const dealId = await newDeal(), id = await addFee(dealId), [{ shares: [{ id: shareId }] }] = await fees(dealId);
      await assert.rejects(() => pay(dealId, id, 1, shareId), stale);
      await status(dealId, id, 1, "INVOICED", { invoicedOn: "2026-12-18", invoiceReference: "INV-7" }); await status(dealId, id, 2, "RECEIVED", { invoicedOn: "2026-12-18", invoiceReference: "INV-7" });
      assert.deepEqual((await fees(dealId)).map(row => [row.status, row.invoiceReference, row.receivedOn, row.shares[0].status]), [["RECEIVED", "INV-7", "2026-12-20", "DUE"]]);
      await assert.rejects(() => server(sdk.removeDealFee, { ...owner, dealId, id, revision: 3, metadata: {} }), stale);
      await pay(dealId, id, 3, shareId, { notify: true, notifyMembershipId: f.memberAgentA, noticeTitle: "Your commission is marked as paid", noticeBody: "AED 15,000" });
      assert.deepEqual((await server(sdk.myDealShares, { ...agent, dealId })).shares.map(row => [row.status, row.paidOn]), [["PAID", "2026-12-22"]]);
      await assert.rejects(() => pay(dealId, id, 4, shareId), stale);
      await assert.rejects(() => status(dealId, id, 4, "INVOICED"), paidFirst);
      await assert.rejects(() => server(sdk.updateDealFee, { ...owner, dealId, id, revision: 4, dealRevision: 1, ...terms }), paidFirst);
      await pay(dealId, id, 4, shareId, { from: "PAID", to: "DUE", paidOn: null }); await status(dealId, id, 5, "INVOICED");
      assert.deepEqual((await fees(dealId)).map(row => [row.status, row.receivedOn ?? null, row.shares[0].status, row.shares[0].paidOn ?? null]), [["INVOICED", null, "NOT_DUE", null]]);
    });

    it("Finance adds up per status, filters by agent and date, and leaves out what a lost deal will never bring", async () => {
      const sums = async (changes = {}) => { const { fees: rows, shares } = await server(sdk.financeTotals, { ...owner, everyoneIn: f.orgA, ...changes }); return { get: (state, key = "amount") => Number(rows.find(row => row.status === state)?.[key] ?? 0), due: Number(shares.find(row => row.status === "DUE")?.amount ?? 0) }; };
      const before = await sums(), only = { membershipId: f.memberSharedA, everyoneIn: NOBODY }, sharedBefore = await sums(only);
      const first = await newDeal(), second = await newDeal(), lost = await newDeal({ status: "LOST" });
      await addFee(first, owner, { memberIds: [], share1: false }); await addFee(lost);
      const id = await addFee(second, owner, { memberIds: [f.memberSharedA], ...share(1, f.memberSharedA, 5000, 1500000) }); await status(second, id, 1, "RECEIVED", { receivedOn: "2031-03-04" });
      const after = await sums(), sharedAfter = await sums(only);
      assert.deepEqual([after.get("EXPECTED") - before.get("EXPECTED"), after.get("RECEIVED") - before.get("RECEIVED"), after.get("RECEIVED", "agency") - before.get("RECEIVED", "agency"), after.due - before.due], [4000000, 4000000, 1500000, 1500000]);
      assert.deepEqual([sharedAfter.get("EXPECTED") - sharedBefore.get("EXPECTED"), sharedAfter.get("RECEIVED") - sharedBefore.get("RECEIVED")], [0, 4000000]);
      const listed = async changes => (await server(sdk.financeFees, { ...owner, everyoneIn: f.orgA, limit: 200, ...changes })).fees.map(row => uuid(row.deal.id));
      assert.deepEqual(await listed({ from: "2031-03-01", to: "2031-03-31" }), [uuid(second)]); assert.deepEqual(await listed({ from: "2031-04-01" }), []);
      const everything = await listed(); assert.ok(everything.includes(uuid(first))); assert.ok(!everything.includes(uuid(lost)));
      assert.deepEqual((await server(sdk.financeFees, { ...ownerB, everyoneIn: f.orgB, limit: 200 })).fees, []);
    });

    it("the VAT switch and usual shares belong to one company, and are audited", async () => {
      await server(sdk.saveCommissionSettings, { ...owner, vatRegistered: false }); await server(sdk.saveAgentCommission, { ...owner, membershipId: f.memberAgentA, shareBps: 5500, keep: true });
      let setup = await server(sdk.commissionSetup, owner);
      assert.equal(setup.settings.vatRegistered, false); assert.deepEqual(setup.defaults.map(row => [uuid(row.membershipId), row.shareBps]), [[uuid(f.memberAgentA), 5500]]);
      const theirs = await server(sdk.commissionSetup, ownerB); assert.equal(theirs.settings, null); assert.deepEqual(theirs.defaults, []);
      await assert.rejects(() => server(sdk.saveAgentCommission, { ...ownerB, membershipId: f.memberAgentA, shareBps: 1, keep: true }), /DEAL_AGENT_INVALID/);
      await server(sdk.saveAgentCommission, { ...owner, membershipId: f.memberAgentA, keep: false }); await server(sdk.saveCommissionSettings, { ...owner, vatRegistered: true });
      setup = await server(sdk.commissionSetup, owner); assert.equal(setup.settings.vatRegistered, true); assert.deepEqual(setup.defaults, []);
      const { auditLogs } = await admin("query ($o: UUID!) { auditLogs(where: {organizationId: {eq: $o}, action: {eq: COMMISSION_SETTINGS_CHANGED}}) {actorUid} }", { o: f.orgA });
      assert.equal(auditLogs.length, 4); assert.ok(auditLogs.every(row => row.actorUid === "owner-a"));
    });
  });
}
