import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 9 D1: deals (docs/DEALS_PLAN.md). Synthetic data only. The rules themselves are in tests/deals.test.ts; these
// cases prove what the database refuses, and that a move changes the deal, lead, property and listings together.
const uuid = value => String(value).replaceAll("-", "").toLowerCase();
const PIPELINE = "00000000-0000-4000-8000-000000000100";

export function registerDealCases({ sdk, run, forbidden, dc }) {
  describe("Phase 9 deals", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const admin = async (query, variables = {}) => (await dc.executeGraphql(query, { variables })).data;
    const as = (actorUid, organizationId = f.orgA) => ({ organizationId, actorUid });
    const owner = as("owner-a"), agent = as("agent-a"), manager = as("manager-a"), ownerB = as("owner-b", f.orgB);
    const missing = /DEAL_NOT_FOUND/, adminOnly = /DEAL_ADMIN_REQUIRED/, stale = /DEAL_CHANGED_RELOAD/;

    const newLead = async (changes = {}) => {
      const id = randomUUID();
      await admin("mutation ($data: Lead_Data!) { lead_insert(data: $data) }", { data: { organizationId: f.orgA, id, fullName: "Deal Client", status: "CONTACTED", assignedMembershipId: f.memberAgentA, createdByUid: "owner-a", updatedByUid: "owner-a", ...changes } });
      return id;
    };
    const newProperty = async (changes = {}) => {
      const id = randomUUID();
      await admin("mutation ($data: Property_Data!) { property_insert(data: $data) }", { data: { organizationId: f.orgA, id, propertyReference: `D-${id.slice(0, 8)}`, propertyType: "APARTMENT", inventoryStatus: "AVAILABLE", assignedMembershipId: f.memberAgentA, createdByUid: "owner-a", updatedByUid: "owner-a", ...changes } });
      return id;
    };
    const newListing = async (propertyId, changes = {}) => {
      const id = randomUUID();
      await admin("mutation ($data: PropertyListing_Data!) { propertyListing_insert(data: $data) }", { data: { organizationId: f.orgA, id, propertyId, listingReference: `L-${id.slice(0, 8)}`, listingPurpose: "SALE", marketType: "SECONDARY", title: "Test listing", askingPriceMinor: "100", listingStatus: "ACTIVE", createdByUid: "owner-a", updatedByUid: "owner-a", ...changes } });
      return id;
    };
    const stageId = async (status, organizationId = f.orgA) => (await admin("query ($o: UUID!, $p: UUID!, $s: LeadStatus!) { pipelineStages(where: {organizationId: {eq: $o}, pipelineId: {eq: $p}, status: {eq: $s}}, limit: 1) {id} }", { o: organizationId, p: PIPELINE, s: status })).pipelineStages[0].id;
    const leadTo = async (from, to) => ({ changeLead: true, leadFrom: from, leadTo: to, leadPipelineId: PIPELINE, leadStageId: await stageId(to), leadMetadata: { previousStatus: from, status: to } });
    const create = async (who = agent, changes = {}) => {
      const id = randomUUID(), leadId = changes.leadId ?? await newLead();
      await server(sdk.createDeal, { ...who, id, leadId, dealType: "READY_SALE", propertyText: "Marina 1204", priceMinor: "200000000", responsibleMembershipId: who.actorUid === "agent-a" ? f.memberAgentA : f.memberOwnerA, metadata: { price: 200000000 }, ...changes });
      return id;
    };
    const get = async (id, who = owner) => (await server(sdk.getDeal, { ...who, id })).deal;
    const move = async (id, who = agent, changes = {}) => {
      const deal = await get(id);
      return server(sdk.moveDeal, { ...who, id, revision: deal.revision, leadId: deal.leadId, propertyId: deal.propertyId, status: "OPEN", stage: "FORM_F_SIGNED", propertyHeld: deal.propertyHeld, heldListingIds: deal.heldListingIds ?? [], leadClosed: false, kind: "STAGE_CHANGED", action: "DEAL_STAGE_CHANGED", metadata: {}, ...changes });
    };
    const reserve = listings => ({ propertyHeld: true, heldListingIds: listings, changeProperty: true, propertyFrom: "AVAILABLE", propertyTo: "RESERVED", propertyMetadata: { from: "AVAILABLE", to: "RESERVED" },
      ...(listings.length ? { changeListings: true, listingIds: listings, listingFrom: "ACTIVE", listingTo: "UNDER_OFFER", listing1: true, listing2: listings.length > 1, listingMetadata: { from: "ACTIVE", to: "UNDER_OFFER" }, listingPayload: { previousStatus: "ACTIVE", status: "UNDER_OFFER" } } : {}) });
    const lead = async id => (await admin("query ($o: UUID!, $id: UUID!) { lead(key: {organizationId: $o, id: $id}) {status pipelineStageId firstResponseAt firstResponseKind} }", { o: f.orgA, id })).lead;
    const property = async id => (await admin("query ($o: UUID!, $id: UUID!) { property(key: {organizationId: $o, id: $id}) {inventoryStatus propertyListings_on_property(orderBy: [{listingReference: ASC}]) {id listingStatus}} }", { o: f.orgA, id })).property;
    const audits = async targetId => (await admin("query ($id: UUID!) { auditLogs(where: {targetId: {eq: $id}}, orderBy: [{createdAt: ASC}]) {action actorUid targetType} }", { id: targetId })).auditLogs;
    const events = async targetId => (await admin("query ($id: UUID!) { automationEvents(where: {targetId: {eq: $id}}, orderBy: [{createdAt: ASC}]) {triggerType payload} }", { id: targetId })).automationEvents;

    it("members can never call these operations themselves", async () => {
      const id = await create();
      await forbidden(sdk.getDeal, "owner-a", { ...owner, id });
      await forbidden(sdk.listDeals, "owner-a", owner);
      await forbidden(sdk.leadDeals, "owner-a", { ...owner, leadId: f.leadA });
      await forbidden(sdk.addDealNote, "owner-a", { ...owner, id, note: "x" });
      await forbidden(sdk.moveDeal, "owner-a", { ...owner, id, revision: 1, leadId: f.leadA, status: "WON", stage: "TRANSFERRED", propertyHeld: false, heldListingIds: [], leadClosed: false, kind: "WON", action: "DEAL_WON", metadata: {} });
    });

    it("creating a deal moves the lead to Negotiation in the same step, with its history, audit and workflow event", async () => {
      const leadId = await newLead(), id = await create(agent, { leadId, ...await leadTo("CONTACTED", "NEGOTIATION") });
      const saved = await lead(leadId);
      assert.deepEqual([saved.status, uuid(saved.pipelineStageId), saved.firstResponseKind, Boolean(saved.firstResponseAt)], ["NEGOTIATION", uuid(await stageId("NEGOTIATION")), "STATUS_CHANGED", true]);
      assert.deepEqual((await events(leadId)).map(row => [row.triggerType, row.payload.status]), [["lead.status_changed", "NEGOTIATION"]]);
      assert.deepEqual((await audits(leadId)).map(row => [row.action, row.actorUid]), [["LEAD_STATUS_CHANGED", "agent-a"]]);
      assert.deepEqual((await audits(id)).map(row => [row.action, row.targetType]), [["DEAL_CREATED", "DEAL"]]);
      const deal = await get(id, agent);
      assert.deepEqual([deal.status, deal.stage, deal.revision, String(deal.priceMinor), deal.events.map(row => row.kind).join()], ["OPEN", "OFFER", 1, "200000000", "CREATED"]);
    });

    it("a deal needs an open lead the person may open, a member of the company, and nobody else's lead", async () => {
      const theirs = await newLead({ assignedMembershipId: f.memberSharedA });
      await assert.rejects(() => create(agent, { leadId: theirs }), /LEAD_NOT_FOUND_OR_FORBIDDEN/);
      await assert.rejects(() => create(manager, { leadId: theirs, responsibleMembershipId: f.memberManagerA }), /LEAD_NOT_FOUND_OR_FORBIDDEN/);
      await assert.rejects(() => create(owner, { leadId: f.leadB }), /LEAD_NOT_FOUND_OR_FORBIDDEN/);
      await assert.rejects(async () => create(owner, { leadId: await newLead({ status: "LOST" }) }), /LEAD_NOT_FOUND_OR_FORBIDDEN/);
      await assert.rejects(() => create(agent, { responsibleMembershipId: f.memberSharedA }), /DEAL_AGENT_INVALID/, "an agent cannot hand a deal to a colleague");
      await assert.rejects(() => create(owner, { responsibleMembershipId: f.memberSuspendedA }), /DEAL_AGENT_INVALID/);
      await assert.rejects(() => create(as("suspended-a")), /ACTIVE_MEMBERSHIP_REQUIRED/);
      // Other suites expect this member to have no leads.
      await admin("mutation ($o: UUID!, $id: UUID!) { lead_delete(key: {organizationId: $o, id: $id}) }", { o: f.orgA, id: theirs });
      // The lead changed since the person saw it: nothing is created.
      const moved = await newLead({ status: "QUALIFIED" });
      await assert.rejects(async () => create(agent, { leadId: moved, ...await leadTo("CONTACTED", "NEGOTIATION") }), /DEAL_LEAD_CHANGED/);
      assert.equal((await server(sdk.leadDeals, { ...owner, leadId: moved })).deals.length, 0);
    });

    it("a property comes from inventory the person works with: all for owners, their own for agents, none for managers", async () => {
      const own = await newProperty(), other = await newProperty({ assignedMembershipId: f.memberSharedA }), sold = await newProperty({ inventoryStatus: "SOLD" });
      await create(agent, { propertyId: own, propertyText: null });
      await create(owner, { propertyId: other, propertyText: null });
      await assert.rejects(() => create(agent, { propertyId: other, propertyText: null }), /DEAL_PROPERTY_INVALID/);
      await assert.rejects(() => create(owner, { propertyId: sold, propertyText: null }), /DEAL_PROPERTY_INVALID/);
      const managed = await newLead({ assignedMembershipId: f.memberManagerA });
      await assert.rejects(() => create(manager, { leadId: managed, responsibleMembershipId: f.memberManagerA, propertyId: own, propertyText: null }), /DEAL_PROPERTY_INVALID/);
      const found = async who => (await server(sdk.dealPropertyChoices, { ...who, search: "%D-%", limit: 50 })).properties.map(row => uuid(row.id));
      const forAgent = await found(agent);
      assert.ok(forAgent.includes(uuid(own)) && !forAgent.includes(uuid(other)));
      assert.ok((await found(owner)).includes(uuid(other)));
      assert.deepEqual(await found(manager), []);
      // The other company may have properties of its own from other suites: it finds those and never one of ours.
      const { properties: ofB } = await admin("query ($o: UUID!) { properties(where: {organizationId: {eq: $o}}, limit: 1000) {id} }", { o: f.orgB });
      const allowed = new Set(ofB.map(row => uuid(row.id))), forB = await found(ownerB);
      assert.ok(!allowed.has(uuid(own)) && !allowed.has(uuid(other)));
      assert.deepEqual(forB.filter(id => !allowed.has(id)), [], "another company's inventory is never offered");
    });

    it("a deal is open to its agent and to owners and administrators, and to nobody else in any company", async () => {
      const id = await create();
      for (const who of [agent, owner, as("admin-a")]) assert.ok(await get(id, who), who.actorUid);
      for (const who of [manager, as("shared-agent"), ownerB, as("owner-a", f.orgB)]) {
        const seen = await server(sdk.getDeal, { ...who, id }).then(data => data.deal, error => { assert.match(error.message, /ACTIVE_MEMBERSHIP_REQUIRED/); return null; });
        assert.equal(seen, null, who.actorUid);
        await assert.rejects(() => server(sdk.addDealNote, { ...who, id, note: "x" }), /DEAL_NOT_FOUND|ACTIVE_MEMBERSHIP_REQUIRED/, who.actorUid);
        await assert.rejects(() => move(id, who), /DEAL_NOT_FOUND|ACTIVE_MEMBERSHIP_REQUIRED/, who.actorUid);
      }
      const listed = async who => (await server(sdk.listDeals, { ...who, limit: 100 })).deals.map(row => uuid(row.id));
      assert.ok((await listed(agent)).includes(uuid(id)) && (await listed(owner)).includes(uuid(id)));
      assert.ok(!(await listed(as("shared-agent"))).includes(uuid(id)));
      assert.deepEqual(await listed(ownerB), []);
      const board = await server(sdk.dealBoard, { ...agent, dealType: "READY_SALE", wonSince: new Date(Date.now() - 86_400_000).toISOString() });
      assert.ok(board.open.some(row => uuid(row.id) === uuid(id)));
      await assert.rejects(() => server(sdk.dealAgents, agent), adminOnly);
      assert.ok((await server(sdk.dealAgents, owner)).members.every(row => uuid(row.id) !== uuid(f.memberSuspendedA)));
    });

    it("the list filters by status, kind, agent and words, and counts what it filters", async () => {
      const word = `Zed${randomUUID().slice(0, 6)}`, id = await create(owner, { leadId: await newLead({ fullName: `${word} Buyer` }) });
      const list = async changes => { const data = await server(sdk.listDeals, { ...owner, search: `%${word}%`, ...changes }); return [data.deals.map(row => uuid(row.id)), data.total[0]?.count ?? 0]; };
      assert.deepEqual(await list({}), [[uuid(id)], 1]);
      assert.deepEqual(await list({ stage: "OFFER", minimumPriceMinor: "200000000", maximumPriceMinor: "200000000" }), [[uuid(id)], 1]);
      assert.deepEqual(await list({ status: "OPEN", dealType: "READY_SALE", responsibleMembershipId: f.memberOwnerA }), [[uuid(id)], 1]);
      for (const changes of [{ status: "WON" }, { dealType: "RENTAL" }, { responsibleMembershipId: f.memberAgentA }, { stage: "FORM_F_SIGNED" }, { minimumPriceMinor: "200000001" }, { maximumPriceMinor: "199999999" }]) assert.deepEqual(await list(changes), [[], 0]);
    });

    it("leaving Offer reserves the unit and its listings with their history; a second deal cannot reserve it too", async () => {
      const unit = await newProperty(), listings = [await newListing(unit), await newListing(unit)], paused = await newListing(unit, { listingStatus: "PAUSED" });
      const first = await create(agent, { propertyId: unit, propertyText: null }), second = await create(owner, { propertyId: unit, propertyText: null });
      await move(first, agent, reserve(listings));
      const state = await property(unit), statusOf = id => state.propertyListings_on_property.find(row => uuid(row.id) === uuid(id)).listingStatus;
      assert.deepEqual([state.inventoryStatus, ...listings.map(statusOf), statusOf(paused)], ["RESERVED", "UNDER_OFFER", "UNDER_OFFER", "PAUSED"]);
      for (const id of listings) assert.deepEqual([(await audits(id)).map(row => row.action), (await events(id)).map(row => row.payload.status)], [["PROPERTY_LISTING_UPDATED"], ["UNDER_OFFER"]]);
      assert.deepEqual((await audits(unit)).map(row => row.action), ["PROPERTY_UPDATED"]);
      await assert.rejects(() => move(second, owner, reserve([])), /DEAL_PROPERTY_TAKEN/);
      const untouched = await get(second);
      assert.deepEqual([untouched.stage, untouched.revision, untouched.propertyHeld], ["OFFER", 1, false], "the refused move changed nothing");
    });

    it("two deals reserving one unit at the same moment: exactly one succeeds", async () => {
      const unit = await newProperty(), deals = [await create(agent, { propertyId: unit, propertyText: null }), await create(owner, { propertyId: unit, propertyText: null })];
      const results = await Promise.allSettled([move(deals[0], agent, reserve([])), move(deals[1], owner, reserve([]))]);
      assert.deepEqual(results.map(row => row.status).sort(), ["fulfilled", "rejected"]);
      assert.equal((await Promise.all(deals.map(id => get(id)))).filter(deal => deal.propertyHeld).length, 1);
    });

    it("a listing that changed meanwhile stops the whole move", async () => {
      const unit = await newProperty(), listing = await newListing(unit, { listingStatus: "PAUSED" }), id = await create(agent, { propertyId: unit, propertyText: null });
      await assert.rejects(() => move(id, agent, reserve([listing])), /DEAL_LISTING_CHANGED/);
      assert.deepEqual([(await property(unit)).inventoryStatus, (await get(id)).stage], ["AVAILABLE", "OFFER"]);
    });

    it("only an owner or administrator can win or reopen; winning closes the lead and sells the unit together", async () => {
      const leadId = await newLead({ status: "NEGOTIATION" }), unit = await newProperty(), id = await create(agent, { leadId, propertyId: unit, propertyText: null });
      await move(id, agent, reserve([]));
      const win = { status: "WON", stage: "TRANSFERRED", kind: "WON", action: "DEAL_WON", closedAt: new Date().toISOString(), leadClosed: true, changeProperty: true, propertyFrom: "RESERVED", propertyTo: "SOLD", propertyMetadata: {}, ...await leadTo("NEGOTIATION", "WON") };
      await assert.rejects(() => move(id, agent, win), adminOnly);
      assert.deepEqual([(await get(id)).status, (await lead(leadId)).status], ["OPEN", "NEGOTIATION"]);
      await move(id, as("admin-a"), { ...win, notify: true, notifyMembershipId: f.memberAgentA, noticeTitle: "Your deal is won", noticeBody: "D-1" });
      assert.deepEqual([(await get(id)).status, (await lead(leadId)).status, (await property(unit)).inventoryStatus], ["WON", "WON", "SOLD"]);
      const reopen = { status: "OPEN", stage: "NOC_RECEIVED", kind: "REOPENED", action: "DEAL_REOPENED" };
      await assert.rejects(() => move(id, agent, reopen), adminOnly);
      await assert.rejects(() => move(id, agent, { status: "LOST" }), adminOnly, "a closed deal is not an agent's to change");
      await move(id, owner, reopen);
      const { notices } = await admin("query ($id: UUID!) { notices: inAppNotifications(where: {dealId: {eq: $id}}) {type audience recipientMembershipId} }", { id });
      assert.deepEqual(notices.map(row => [row.type, row.audience, uuid(row.recipientMembershipId)]), [["DEAL", "MEMBER", uuid(f.memberAgentA)]]);
    });

    it("an agent asks for approval once; an administrator can decline, and any move clears the request", async () => {
      const id = await create(), notice = { noticeTitle: "Ready", noticeBody: "D-1" };
      await assert.rejects(() => server(sdk.requestDealWin, { ...agent, id, revision: 1, ...notice }), stale, "not from Offer");
      await move(id);
      await server(sdk.requestDealWin, { ...agent, id, revision: 2, ...notice });
      await assert.rejects(() => server(sdk.requestDealWin, { ...agent, id, revision: 3, ...notice }), stale);
      await assert.rejects(() => server(sdk.declineDealWin, { ...agent, id, revision: 3 }), adminOnly);
      await assert.rejects(() => server(sdk.declineDealWin, { ...ownerB, id, revision: 3 }), stale);
      await server(sdk.declineDealWin, { ...owner, id, revision: 3, note: "Send the NOC first" });
      await server(sdk.requestDealWin, { ...agent, id, revision: 4, ...notice });
      assert.ok((await get(id)).winRequestedAt);
      await move(id, agent, { stage: "NOC_RECEIVED" });
      const deal = await get(id);
      assert.deepEqual([deal.winRequestedAt, deal.events.filter(row => row.kind.startsWith("WIN_")).length], [null, 3]);
      const { notices } = await admin("query ($id: UUID!) { notices: inAppNotifications(where: {dealId: {eq: $id}}) {audience} }", { id });
      assert.deepEqual(notices.map(row => row.audience), ["ADMIN", "ADMIN"]);
    });

    it("a change made from an old view is refused, and terms are kept once the deal leaves Offer", async () => {
      const id = await create(), terms = { ...agent, id, dealType: "READY_SALE", propertyText: "Marina 1204", priceMinor: "210000000", metadata: {} };
      await server(sdk.updateDealTerms, { ...terms, revision: 1, dealType: "RENTAL" });
      await assert.rejects(() => server(sdk.updateDealTerms, { ...terms, revision: 1 }), stale);
      await move(id, agent, { stage: "CONTRACT_SIGNED" });
      await assert.rejects(() => server(sdk.updateDealTerms, { ...terms, revision: 3 }), /DEAL_PROPERTY_LOCKED/, "the kind of deal");
      await assert.rejects(() => server(sdk.updateDealTerms, { ...terms, revision: 3, dealType: "RENTAL", propertyText: "Another" }), /DEAL_PROPERTY_LOCKED/);
      await server(sdk.updateDealTerms, { ...terms, revision: 3, dealType: "RENTAL", priceMinor: "9000000", depositMinor: "500000", expectedCompletion: "2027-02-01" });
      const deal = await get(id);
      assert.deepEqual([String(deal.priceMinor), String(deal.depositMinor), deal.expectedCompletion, deal.revision], ["9000000", "500000", "2027-02-01", 4]);
    });

    it("a property on the deal stays usable on it after Offer, although another status would refuse it", async () => {
      const unit = await newProperty(), id = await create(agent, { propertyId: unit, propertyText: null });
      await move(id, agent, reserve([]));
      await admin("mutation ($o: UUID!, $id: UUID!) { property_update(key: {organizationId: $o, id: $id}, data: {inventoryStatus: INACTIVE}) }", { o: f.orgA, id: unit });
      await server(sdk.updateDealTerms, { ...agent, id, revision: 2, dealType: "READY_SALE", propertyId: unit, priceMinor: "190000000", metadata: {} });
      assert.equal(String((await get(id)).priceMinor), "190000000");
    });

    it("only owners and administrators give a deal to someone else, who then sees it instead of the first agent", async () => {
      const id = await create(), change = { id, revision: 1, responsibleMembershipId: f.memberSharedA, metadata: {}, notify: true, notifyMembershipId: f.memberSharedA, noticeTitle: "New deal", noticeBody: "D-1" };
      await assert.rejects(() => server(sdk.changeDealAgent, { ...agent, ...change }), adminOnly);
      await assert.rejects(() => server(sdk.changeDealAgent, { ...owner, ...change, responsibleMembershipId: f.memberSuspendedA }), /DEAL_AGENT_INVALID/);
      await server(sdk.changeDealAgent, { ...owner, ...change });
      assert.deepEqual([await get(id, agent), Boolean(await get(id, as("shared-agent")))], [null, true]);
    });

    it("people on a deal: at most twelve, removed with a line in the history, and never across deals", async () => {
      const id = await create(), other = await create(), add = (name, deal = id) => { const partyId = randomUUID(); return server(sdk.addDealParty, { ...agent, id: deal, partyId, role: "SELLER", name, metadata: { role: "SELLER", name } }).then(() => partyId); };
      const first = await add("Seller One"), foreign = await add("Elsewhere", other);
      await assert.rejects(() => server(sdk.removeDealParty, { ...agent, id, partyId: foreign }), /DEAL_PARTY_NOT_FOUND/);
      for (let index = 1; index < 12; index += 1) await add(`Person ${index}`);
      await assert.rejects(() => add("Thirteen"), /DEAL_PARTY_LIMIT/);
      await server(sdk.removeDealParty, { ...agent, id, partyId: first });
      const deal = await get(id);
      assert.equal(deal.parties.length, 11);
      assert.deepEqual(deal.events.find(row => row.kind === "PARTY_REMOVED").metadata, { role: "SELLER", name: "Seller One" });
      assert.ok((await audits(id)).every(row => row.targetType === "DEAL"));
      void missing;
    });

    it("the deals of a lead and of a property follow the same access", async () => {
      const leadId = await newLead(), unit = await newProperty(), id = await create(agent, { leadId, propertyId: unit, propertyText: null }), hidden = await create(owner, { leadId, propertyId: unit, propertyText: null });
      const ofLead = async who => (await server(sdk.leadDeals, { ...who, leadId })).deals.map(row => uuid(row.id)), ofUnit = async who => (await server(sdk.propertyDeals, { ...who, propertyId: unit })).deals.map(row => uuid(row.id));
      for (const list of [ofLead, ofUnit]) { assert.deepEqual(await list(agent), [uuid(id)]); assert.deepEqual((await list(owner)).sort(), [uuid(id), uuid(hidden)].sort()); }
      assert.equal((await server(sdk.leadDeals, { ...as("shared-agent"), leadId })).lead, null);
      assert.deepEqual(await ofUnit(ownerB), []);
    });

    // --- Connections (D4.2) ---
    it("each change of a deal leaves exactly one event, with where it came from, and a refused or unrelated change leaves none", async () => {
      const leadId = await newLead({ status: "NEGOTIATION" }), id = await create(agent, { leadId }), seen = async () => (await events(id)).map(row => [row.triggerType, row.payload]);
      const closing = { closedAt: new Date().toISOString() }, on = (previousStage, stage, previousStatus = "OPEN", status = "OPEN") => ({ leadId: uuid(leadId), previousStage, stage, previousStatus, status });
      await move(id);
      await move(id, agent, { stage: "OFFER" });
      await assert.rejects(() => move(id, agent, { status: "WON", stage: "TRANSFERRED", kind: "WON", action: "DEAL_WON", ...closing }), adminOnly);
      await server(sdk.addDealNote, { ...agent, id, note: "Called the client" });
      await move(id, owner, { status: "WON", stage: "TRANSFERRED", kind: "WON", action: "DEAL_WON", ...closing });
      await move(id, owner, { stage: "NOC_RECEIVED", kind: "REOPENED", action: "DEAL_REOPENED" });
      await move(id, agent, { status: "LOST", stage: "NOC_RECEIVED", kind: "LOST", action: "DEAL_LOST", lostReason: "CLIENT_WITHDREW", ...closing });
      const rows = (await seen()).map(([type, payload]) => [type, { ...payload, leadId: uuid(payload.leadId) }]);
      assert.deepEqual(rows, [
        ["deal.created", { leadId: uuid(leadId), stage: "OFFER", status: "OPEN" }],
        ["deal.stage_changed", on("OFFER", "FORM_F_SIGNED")], ["deal.stage_changed", on("FORM_F_SIGNED", "OFFER")],
        ["deal.won", on("OFFER", "TRANSFERRED", "OPEN", "WON")], ["deal.reopened", on("TRANSFERRED", "NOC_RECEIVED", "WON", "OPEN")],
        ["deal.lost", on("NOC_RECEIVED", "NOC_RECEIVED", "OPEN", "LOST")],
      ]);
    });

    it("a workflow reads a deal as the person it runs for: all for owners, a manager only their own, never another company's", async () => {
      const facts = (uid, dealId, organizationId = f.orgA) => run(sdk.automationFacts, uid, { organizationId, since: new Date(0).toISOString(), hasLead: false, hasListing: false, hasViewing: false, hasFollowUp: false, hasWorkTask: false, hasContact: false, dealId, hasDeal: true });
      const id = await create(), theirs = await create(owner, { responsibleMembershipId: f.memberManagerA });
      const shown = (await facts("owner-a", id)).deal;
      assert.deepEqual([shown.status, shown.stage, String(shown.priceMinor), uuid(shown.responsibleMembershipId)], ["OPEN", "OFFER", "200000000", uuid(f.memberAgentA)]);
      assert.deepEqual(Object.keys(shown).sort(), ["dealType", "id", "leadId", "lostReason", "priceMinor", "responsibleMembershipId", "stage", "status"], "no commission, deposit or notes");
      assert.equal((await facts("manager-a", id)).deal, null); assert.ok((await facts("manager-a", theirs)).deal);
      assert.equal((await facts("owner-b", id, f.orgB)).deal, null);
      await assert.rejects(() => facts("agent-a", id), /EXECUTOR_NOT_AUTHORIZED/);
    });

    it("a workflow's task and notification carry the deal, and only a deal of the same company", async () => {
      const id = await create(), other = randomUUID();
      const { memberships } = await admin("query ($o: UUID!) { memberships(where: {organizationId: {eq: $o}}, limit: 1) {id} }", { o: f.orgB });
      await admin("mutation ($data: Deal_Data!) { deal_insert(data: $data) }", { data: { organizationId: f.orgB, id: other, leadId: f.leadB, dealType: "RENTAL", propertyText: "B flat", priceMinor: "100", responsibleMembershipId: memberships[0].id, createdByUid: "owner-b", updatedByUid: "owner-b" } });
      const task = { organizationId: f.orgA, id: randomUUID(), title: "Chase the NOC", dueAt: new Date().toISOString(), assignedMembershipId: f.memberAgentA, listingId: null, leadId: null, dealId: id, eventId: randomUUID(),
        originalEventId: randomUUID(), parentExecutionId: randomUUID(), originWorkflowId: randomUUID(), chainDepth: 1 };
      await run(sdk.automationCreateWorkTask, "owner-a", task);
      const mine = (await run(sdk.listMyTasks, "agent-a", { organizationId: f.orgA, limit: 100 })).workTasks.find(row => uuid(row.id) === uuid(task.id));
      assert.deepEqual([uuid(mine.dealId), mine.leadId], [uuid(id), null]);
      await assert.rejects(() => run(sdk.automationCreateWorkTask, "owner-a", { ...task, id: randomUUID(), eventId: randomUUID(), dealId: other }), /AUTOMATION_TARGET_INVALID/);
      const notice = { organizationId: f.orgA, id: randomUUID(), audience: "MEMBER", recipientMembershipId: f.memberAgentA, leadId: null, dealId: id, title: "Deal moved", body: "D-1" };
      await run(sdk.automationNotify, "owner-a", notice);
      await assert.rejects(() => run(sdk.automationNotify, "owner-a", { ...notice, id: randomUUID(), dealId: other }), /AUTOMATION_TARGET_INVALID/);
    });

    it("the public API reads the key's company only, while its creator is an owner or administrator, and no commission or notes", async () => {
      const id = await create(agent, { notes: "PRIVATE-NOTE" }), read = async changes => (await server(sdk.apiDeals, { organizationId: f.orgA, actorUid: "owner-a", limit: 100, ...changes })).deals;
      const [shown] = await read({ dealId: id });
      assert.deepEqual([shown.status, shown.stage, shown.price, shown.client_name, shown.property_text, shown.agent_email], ["OPEN", "OFFER", 2_000_000, "Deal Client", "Marina 1204", "agent-a@example.test"]);
      assert.doesNotMatch(JSON.stringify(shown), /PRIVATE-NOTE|commission|deposit|fee|phone/i);
      for (const actorUid of ["agent-a", "manager-a", "owner-b", "nobody"]) assert.deepEqual(await read({ actorUid }), [], actorUid);
      assert.deepEqual(await read({ organizationId: f.orgB, actorUid: "owner-b", dealId: id }), []);
      assert.deepEqual(await read({ dealId: id, status: "WON" }), []); assert.deepEqual(await read({ dealId: id, type: "RENTAL" }), []);
      const [first, ...rest] = await read({}), after = await read({ beforeAt: first.created_at, beforeId: first.id });
      assert.deepEqual(after.map(row => row.id), rest.map(row => row.id), "the next page continues without a gap or a repeat");
      await forbidden(sdk.apiDeals, "owner-a", { organizationId: f.orgA, actorUid: "owner-a", limit: 1 });
    });

    it("a notification about a deal carries its ID to the bell", async () => {
      const id = await create();
      await move(id, owner, { status: "LOST", kind: "LOST", action: "DEAL_LOST", stage: "OFFER", lostReason: "CLIENT_WITHDREW", notify: true, notifyMembershipId: f.memberAgentA, noticeTitle: "Your deal fell through", noticeBody: "D-1" });
      const { data } = await sdk.listInAppNotifications(dc, { organizationId: f.orgA, limit: 50, offset: 0 }, { impersonate: { authClaims: { sub: "agent-a", email: "agent-a@example.test", email_verified: true, firebase: { sign_in_provider: "password" } } } });
      assert.ok(data.notifications.some(row => row.type === "DEAL" && uuid(row.dealId) === uuid(id)));
    });
  });
}
