import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 9 D4.1: what deals add up to (docs/DEALS_PLAN.md). The figures are checked against sums made by hand, in months
// far ahead that no other test uses. Open deals are counted as they are now, so those are compared before and after.
const uuid = value => String(value).replaceAll("-", "").toLowerCase();
const NOBODY = "00000000-0000-0000-0000-000000000000";

export function registerDealInsightCases({ sdk, forbidden, dc }) {
  describe("Phase 9 deals: figures", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const admin = async (query, variables = {}) => (await dc.executeGraphql(query, { variables })).data;
    const as = (actorUid, organizationId = f.orgA) => ({ organizationId, actorUid });
    const owner = as("owner-a"), agent = as("agent-a"), manager = as("manager-a"), colleague = as("shared-agent"), ownerB = as("owner-b", f.orgB);
    const strangers = [as("owner-b"), as("owner-a", f.orgB), as("nobody")];
    // March 2031 in Dubai (UTC+4): the first instant belongs to it, the last one no longer does.
    const march = { from: "2031-02-28T20:00:00Z", to: "2031-03-31T20:00:00Z" }, today = "2031-03-15", soon = "2031-04-14";
    const summaryOf = async (who, period = march) => {
      const { kinds } = await server(sdk.dealSummary, { ...who, ...period, before: "2031-01-31T20:00:00Z", today, soon });
      const of = kind => { const row = kinds.find(item => item.kind === kind) ?? {}; return Object.fromEntries(["open_count", "open_value", "won_count", "won_value", "won_before", "soon", "overdue", "approvals"].map(key => [key, Number(row[key] ?? 0)])); };
      return { sale: of("SALE"), rental: of("RENTAL") };
    };
    const report = (who, period = march) => server(sdk.dealReport, { ...who, ...period, bucket: "month", timeZone: "Asia/Dubai" });
    const commission = async (who, period = march) => (await server(sdk.dealReportCommission, { ...who, ...period })).commission;

    const memberOf = organizationId => organizationId === f.orgA ? "owner-a" : "owner-b";
    const newLead = async (changes = {}, organizationId = f.orgA) => {
      const id = randomUUID(), uid = memberOf(organizationId);
      await admin("mutation ($data: Lead_Data!) { lead_insert(data: $data) }", { data: { organizationId, id, fullName: "Figures Client", status: "NEGOTIATION", createdByUid: uid, updatedByUid: uid, ...changes } });
      return id;
    };
    const ownerBMember = async () => (await admin("query ($o: UUID!) { memberships(where: {organizationId: {eq: $o}, userProfileUid: {eq: \"owner-b\"}}) {id} }", { o: f.orgB })).memberships[0].id;
    const newDeal = async (changes = {}, organizationId = f.orgA) => {
      const id = randomUUID(), uid = memberOf(organizationId), leadId = changes.leadId ?? await newLead({}, organizationId);
      await admin("mutation ($data: Deal_Data!) { deal_insert(data: $data) }", { data: { organizationId, id, leadId, dealType: "READY_SALE", propertyText: "Figures 1", priceMinor: "200000000", responsibleMembershipId: organizationId === f.orgA ? f.memberAgentA : await ownerBMember(), createdByUid: uid, updatedByUid: uid, ...changes } });
      return id;
    };
    const won = (closedAt, changes = {}, organizationId) => newDeal({ status: "WON", stage: "TRANSFERRED", closedAt, createdAt: "2031-01-01T08:00:00Z", ...changes }, organizationId);
    const newFee = async (dealId, amountMinor, partnerMinor, status = "EXPECTED", organizationId = f.orgA) => {
      const id = randomUUID(), uid = memberOf(organizationId);
      await admin("mutation ($data: DealFee_Data!) { dealFee_insert(data: $data) }", { data: { organizationId, id, dealId, payer: "BUYER", baseMinor: "200000000", amountMinor, vatBps: 500, vatMinor: String(Number(amountMinor) / 20), partnerBps: 0, partnerMinor, agentsMinor: "0", agencyMinor: String(amountMinor - partnerMinor), status, createdByUid: uid, updatedByUid: uid } });
      return id;
    };
    const newShare = (dealId, feeId, membershipId) => admin("mutation ($data: DealShare_Data!) { dealShare_insert(data: $data) }", { data: { organizationId: f.orgA, id: randomUUID(), dealId, feeId, membershipId, shareBps: 1000, amountMinor: "100000" } });

    it("members can never call these operations themselves", async () => {
      await forbidden(sdk.dealSummary, "owner-a", { ...owner, ...march, before: march.from, today, soon });
      await forbidden(sdk.dealReport, "owner-a", { ...owner, ...march, bucket: "month", timeZone: "Asia/Dubai" });
      await forbidden(sdk.dealReportCommission, "owner-a", { ...owner, ...march });
      await forbidden(sdk.campaignDeals, "owner-a", { ...owner, ...march });
    });

    it("someone outside the company gets no figures, and commission is for owners and administrators only", async () => {
      for (const who of strangers) {
        await assert.rejects(() => summaryOf(who), /ACTIVE_MEMBERSHIP_REQUIRED/);
        await assert.rejects(() => report(who), /ACTIVE_MEMBERSHIP_REQUIRED/);
      }
      for (const who of [...strangers, agent, manager, colleague]) {
        await assert.rejects(() => commission(who), /DEAL_ADMIN_REQUIRED/);
        await assert.rejects(() => server(sdk.campaignDeals, { ...who, ...march }), /DEAL_ADMIN_REQUIRED/);
      }
    });

    it("open deals: sales and rent apart, due soon, late and waiting for approval, each person their own", async () => {
      const everyone = [owner, as("admin-a"), agent, manager, colleague, ownerB], before = await Promise.all(everyone.map(who => summaryOf(who)));
      await newDeal({ expectedCompletion: today });
      await newDeal({ expectedCompletion: soon, winRequestedAt: "2031-03-10T08:00:00Z", winRequestedByUid: "agent-a", priceMinor: "50000000", dealType: "OFF_PLAN_SALE" });
      await newDeal({ expectedCompletion: "2031-03-14", dealType: "RENTAL", priceMinor: "12000000" });
      await newDeal({ expectedCompletion: "2031-04-15", responsibleMembershipId: f.memberManagerA, priceMinor: "7000000" });
      const shared = await newDeal({ dealType: "RENTAL", priceMinor: "1000000" }); await newShare(shared, await newFee(shared, 100000, 0), f.memberSharedA);
      const after = await Promise.all(everyone.map(who => summaryOf(who)));
      const added = after.map((now, index) => ["sale", "rental"].map(kind => ["open_count", "open_value", "soon", "overdue", "approvals", "won_count"].map(key => now[kind][key] - before[index][kind][key]).join()));
      const agents = ["2,250000000,2,0,1,0", "2,13000000,0,1,0,0"], none = "0,0,0,0,0,0";
      assert.deepEqual(added[0], ["3,257000000,2,0,1,0", "2,13000000,0,1,0,0"], "the owner sees every deal");
      assert.deepEqual(added[1], added[0], "so does an administrator");
      assert.deepEqual(added[2], agents, "the agent sees the ones they are responsible for");
      assert.deepEqual(added[3], ["1,7000000,0,0,0,0", none], "a manager is not an administrator here");
      assert.deepEqual(added[4], [none, none], "a share in a colleague's deal does not count");
      assert.deepEqual(added[5], [none, none], "nor does another company's");
    });

    it("won deals count on the Dubai day they were won, and leave the figures when reopened", async () => {
      const first = await won("2031-02-28T20:00:00Z", { createdAt: "2031-02-18T20:00:00Z" });
      await won("2031-03-31T19:59:59Z", { responsibleMembershipId: f.memberOwnerA, priceMinor: "100000000", dealType: "OFF_PLAN_SALE", createdAt: "2031-03-11T19:59:59Z" });
      await won("2031-03-20T08:00:00Z", { dealType: "RENTAL", priceMinor: "12000000", createdAt: "2031-03-19T08:00:00Z" });
      await won("2031-03-31T20:00:00Z"); await won("2031-02-10T08:00:00Z", { dealType: "RENTAL" });
      await won("2031-03-05T08:00:00Z", {}, f.orgB);
      await newDeal({ status: "LOST", closedAt: "2031-03-09T08:00:00Z", lostReason: "PRICE_NOT_AGREED" }); await newDeal({ status: "LOST", closedAt: "2031-03-09T08:00:00Z", lostReason: "PRICE_NOT_AGREED", responsibleMembershipId: f.memberOwnerA, dealType: "RENTAL" });
      const figures = (summary, kind) => [summary[kind].won_count, summary[kind].won_value, summary[kind].won_before];
      const mine = await summaryOf(owner), theirs = await summaryOf(agent), b = await summaryOf(ownerB);
      assert.deepEqual([figures(mine, "sale"), figures(mine, "rental")], [[2, 300000000, 0], [1, 12000000, 1]]);
      assert.deepEqual([figures(theirs, "sale"), figures(theirs, "rental")], [[1, 200000000, 0], [1, 12000000, 1]]);
      assert.deepEqual(figures(b, "sale"), [1, 200000000, 0]);

      const data = await report(owner), kind = type => { const row = data.kinds.find(item => item.deal_type === type); return [Number(row.won_count), row.won_value, Number(row.lost_count), Math.round(Number(row.won_days))]; };
      assert.deepEqual([kind("READY_SALE"), kind("OFF_PLAN_SALE"), kind("RENTAL")], [[1, "200000000", 1, 10], [1, "100000000", 0, 20], [1, "12000000", 1, 1]]);
      assert.deepEqual(data.volume.map(row => [row.bucket, Number(row.sales), row.sales_value, Number(row.rentals), row.rentals_value]), [["2031-03-01", 2, "300000000", 1, "12000000"]], "the first instant is March in Dubai, though February in UTC");
      assert.deepEqual(data.reasons.map(row => [row.reason, Number(row.count)]), [["PRICE_NOT_AGREED", 2]]);
      assert.deepEqual(data.agents.map(row => [uuid(row.membership_id), Number(row.sales), row.sales_value, Number(row.rentals)]), [[uuid(f.memberAgentA), 1, "200000000", 1], [uuid(f.memberOwnerA), 1, "100000000", 0]]);
      const own = await report(agent);
      assert.deepEqual(own.agents.map(row => uuid(row.membership_id)), [uuid(f.memberAgentA)], "an agent's report names nobody else");
      assert.deepEqual([own.kinds.map(row => row.deal_type).sort(), own.reasons.map(row => Number(row.count))], [["READY_SALE", "RENTAL"], [1]]);
      const empty = await report(colleague); assert.deepEqual([empty.kinds, empty.volume, empty.reasons, empty.agents], [[], [], [], []]);

      await admin("mutation ($o: UUID!, $id: UUID!) { deal_update(key: {organizationId: $o, id: $id}, data: {status: OPEN, closedAt: null}) }", { o: f.orgA, id: first });
      assert.deepEqual(figures(await summaryOf(owner), "sale"), [1, 100000000, 0]);
    });

    it("commission on won deals is without VAT, after the partner, and says which deals have no fee", async () => {
      const april = { from: "2031-03-31T20:00:00Z", to: "2031-04-30T20:00:00Z" }, day = "2031-04-10T08:00:00Z", start = await commission(owner, april);
      const one = await won(day), two = await won(day, { dealType: "RENTAL" }); await won(day);
      await newFee(one, 4000000, 1000000, "RECEIVED"); await newFee(one, 500000, 0, "INVOICED"); await newFee(two, 600000, 0);
      const lost = await newDeal({ status: "LOST", closedAt: day }); await newFee(lost, 9000000, 0);
      await newFee(await won(day, {}, f.orgB), 7000000, 0, "RECEIVED", f.orgB);
      const now = await commission(owner, april);
      assert.deepEqual([Number(now.earned) - Number(start.earned), Number(now.received) - Number(start.received), Number(now.without_fee) - Number(start.without_fee)], [4100000, 3000000, 1]);
      const other = await commission(ownerB, april); assert.deepEqual([other.earned, other.received], ["7000000", "7000000"]);
    });

    it("a campaign's deals come from the leads created in the period, whenever they were won, each deal once", async () => {
      const inMay = "2031-05-10T08:00:00Z", may = { from: "2031-04-30T20:00:00Z", to: "2031-05-31T20:00:00Z" }, KEY = `figures-${randomUUID().slice(0, 8)}`;
      const from = async (campaignKey, changes = {}, organizationId = f.orgA) => {
        const id = await newLead({ createdAt: inMay, ...changes }, organizationId);
        await admin("mutation ($data: LeadAttribution_Data!) { leadAttribution_insert(data: $data) }", { data: { organizationId, id: randomUUID(), leadId: id, channel: "LANDING_PAGE", platform: "google", campaignKey, capturedAt: inMay } });
        return id;
      };
      const twice = await from(KEY), rent = await from(KEY); await from(KEY);
      const sold = await won("2031-09-01T08:00:00Z", { leadId: twice }); await newFee(sold, 4000000, 1000000, "RECEIVED"); await newFee(sold, 200000, 0);
      const open = await newDeal({ leadId: twice, priceMinor: "90000000" }); await newFee(open, 1800000, 0);
      await won(inMay, { leadId: rent, dealType: "RENTAL", priceMinor: "12000000" });
      await newDeal({ leadId: rent, status: "LOST", closedAt: inMay, dealType: "RENTAL" });
      // None of these belong: another period, an archived lead, another company with the same campaign name.
      await won(inMay, { leadId: await from(KEY, { createdAt: "2031-04-30T19:59:59Z" }) }); await won(inMay, { leadId: await from(KEY, { archivedAt: inMay }) });
      const theirs = await won(inMay, { leadId: await from(KEY, {}, f.orgB) }, f.orgB); await newFee(theirs, 9900000, 0, "RECEIVED", f.orgB);
      await won(inMay, { leadId: await from(`${KEY}-2`) });
      const read = async (campaignKey, who = owner) => (await server(sdk.campaignDeals, { ...who, ...may, campaignKey })).campaigns;
      const [row, ...rest] = await read(KEY); assert.equal(rest.length, 0);
      assert.deepEqual(Object.fromEntries(Object.entries(row).map(([key, value]) => [key, key === "key" ? value : Number(value)])), {
        key: KEY, won_sales: 1, won_sales_value: 200000000, won_rentals: 1, won_rentals_value: 12000000, open_sales: 1, open_sales_value: 90000000, open_rentals: 0, open_rentals_value: 0,
        earned: 3200000, received: 3000000, without_fee: 1,
      });
      assert.deepEqual((await read(null)).map(item => item.key).filter(key => key.startsWith(KEY)), [KEY, `${KEY}-2`]);
      assert.deepEqual(await read(`${KEY}-none`), []);
      assert.deepEqual((await read(KEY, ownerB)).map(item => item.earned), ["9900000"]);
    });

    it("the deals list can be narrowed to what completes when, and what waits for approval", async () => {
      const list = async (changes, who = owner) => { const data = await server(sdk.listDeals, { ...who, status: "OPEN", limit: 100, ...changes }); return { ids: data.deals.map(row => uuid(row.id)), total: data.total[0]?.count ?? 0 }; };
      const all = await list({}), late = await newDeal({ expectedCompletion: "2031-06-01" }), next = await newDeal({ expectedCompletion: "2031-06-20", winRequestedAt: "2031-06-02T08:00:00Z", winRequestedByUid: "agent-a" }), never = await newDeal();
      assert.equal((await list({})).total, all.total + 3, "without the filter, deals without a date are listed too");
      assert.deepEqual(await list({ expectedFrom: "2031-06-01", expectedTo: "2031-06-10" }), { ids: [uuid(late)], total: 1 });
      const asked = await list({ askedSince: "2031-06-01T00:00:00Z" }); assert.deepEqual(asked, { ids: [uuid(next)], total: 1 });
      assert.ok(!(await list({ expectedTo: "2099-01-01" })).ids.includes(uuid(never)));
      assert.deepEqual((await list({ expectedFrom: "2031-06-01", responsibleMembershipId: NOBODY })).total, 0);
    });
  });
}
