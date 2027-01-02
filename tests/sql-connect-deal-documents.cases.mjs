import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 9 D3: documents (docs/DEALS_PLAN.md#d3-plan-documents). The checklists are tested in tests/deal-documents.test.ts;
// these cases prove who the database gives a file to, who may remove or delete one, and that opening an ID is recorded.
const uuid = value => String(value).replaceAll("-", "").toLowerCase();

export function registerDealDocumentCases({ sdk, forbidden, dc }) {
  describe("Phase 9 deals: documents", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const admin = async (query, variables = {}) => (await dc.executeGraphql(query, { variables })).data;
    const as = (actorUid, organizationId = f.orgA) => ({ organizationId, actorUid });
    const owner = as("owner-a"), agent = as("agent-a"), manager = as("manager-a"), colleague = as("shared-agent"), ownerB = as("owner-b", f.orgB);
    const noDeal = /DEAL_NOT_FOUND|ACTIVE_MEMBERSHIP_REQUIRED/, adminOnly = /DEAL_ADMIN_REQUIRED/, forbiddenFile = /DEAL_DOCUMENT_FORBIDDEN/, changed = /DEAL_DOCUMENT_CHANGED/;
    const outsiders = [manager, colleague, ownerB, as("owner-b"), as("owner-a", f.orgB)];

    const newDeal = async (changes = {}) => {
      const id = randomUUID(), leadId = randomUUID();
      await admin("mutation ($data: Lead_Data!) { lead_insert(data: $data) }", { data: { organizationId: f.orgA, id: leadId, fullName: "Paper Client", status: "NEGOTIATION", createdByUid: "owner-a", updatedByUid: "owner-a" } });
      await admin("mutation ($data: Deal_Data!) { deal_insert(data: $data) }", { data: { organizationId: f.orgA, id, leadId, dealType: "READY_SALE", propertyText: "Marina 1204", priceMinor: "200000000", responsibleMembershipId: f.memberAgentA, createdByUid: "owner-a", updatedByUid: "owner-a", ...changes } });
      return id;
    };
    const file = (changes = {}) => { const id = randomUUID(); return { id, item: "FORM_F", label: null, identity: false, fileName: "form-f.pdf", contentType: "application/pdf", byteSize: 1200, storagePath: `organizations/${f.orgA}/deals/${id}.pdf`, ...changes }; };
    const create = (dealId, who, data) => server(sdk.createDealDocument, { ...who, dealId, ...data });
    const upload = async (dealId, who = agent, changes = {}) => { const data = file(changes); await create(dealId, who, data); await server(sdk.activateDealDocument, { ...who, dealId, id: data.id }); return data.id; };
    const list = async (dealId, who = owner) => (await server(sdk.dealDocuments, { ...who, dealId })).documents;
    const act = (operation, who, dealId, id, extra = {}) => server(operation, { ...who, dealId, id, ...extra });
    const statusOf = async id => (await admin("query ($o: UUID!, $id: UUID!) { dealDocument(key: {organizationId: $o, id: $id}) {status fileName label deleteReason} }", { o: f.orgA, id })).dealDocument;
    const audits = async (dealId, action) => (await admin(`query ($o: UUID!, $d: UUID!) { auditLogs(where: {organizationId: {eq: $o}, targetId: {eq: $d}, action: {eq: ${action}}}, orderBy: [{createdAt: ASC}]) {actorUid metadata} }`, { o: f.orgA, d: dealId })).auditLogs;
    const events = async dealId => (await server(sdk.getDeal, { ...owner, id: dealId })).deal.events.map(row => [row.kind, row.metadata]).reverse();

    it("members can never call these operations themselves", async () => {
      const dealId = await newDeal(), id = await upload(dealId), v = { ...agent, dealId, id };
      for (const name of ["dealChecklist", "dealDocuments"]) await forbidden(sdk[name], "agent-a", { ...agent, dealId });
      for (const name of ["getDealDocument", "activateDealDocument", "discardDealDocument", "recordDealDocumentOpened", "removeDealDocument", "restoreDealDocument", "finishDealDocumentDeletion"]) await forbidden(sdk[name], "owner-a", v);
      await forbidden(sdk.startDealDocumentDeletion, "owner-a", { ...v, reason: "x" });
      await forbidden(sdk.createDealDocument, "agent-a", { ...agent, dealId, ...file() });
      await forbidden(sdk.markDealDocumentNotNeeded, "agent-a", { ...agent, dealId, item: "NOC", reason: "x" });
      await forbidden(sdk.markDealDocumentNeeded, "agent-a", { ...agent, dealId, item: "NOC" });
    });

    it("an upload counts only once its file is stored, and only its uploader can finish or drop it", async () => {
      const dealId = await newDeal(), data = file();
      await create(dealId, agent, data);
      assert.deepEqual((await server(sdk.dealChecklist, { ...agent, dealId })).received, []);
      await assert.rejects(() => act(sdk.activateDealDocument, owner, dealId, data.id), changed);
      await act(sdk.discardDealDocument, owner, dealId, data.id); assert.equal((await statusOf(data.id)).status, "PENDING");
      await act(sdk.activateDealDocument, agent, dealId, data.id);
      assert.deepEqual((await server(sdk.dealChecklist, { ...agent, dealId })).received, [{ item: "FORM_F" }]);
      assert.deepEqual(await events(dealId), [["DOCUMENT_ADDED", { item: "FORM_F" }]]);
      const failed = file(); await create(dealId, agent, failed); await act(sdk.discardDealDocument, agent, dealId, failed.id);
      assert.deepEqual(await statusOf(failed.id), { status: "DELETED", fileName: "", label: null, deleteReason: null });
      await act(sdk.discardDealDocument, agent, dealId, data.id); assert.equal((await statusOf(data.id)).status, "ACTIVE", "a stored file cannot be dropped this way");
    });

    it("the responsible agent, owners and administrators reach the files; nobody else does", async () => {
      const dealId = await newDeal(), id = await upload(dealId, agent, { item: "BUYER_ID", identity: true, fileName: "passport.pdf" });
      assert.deepEqual((await list(dealId, agent)).map(row => [uuid(row.id), row.fileName]), [[uuid(id), "passport.pdf"]]);
      assert.ok(!JSON.stringify(await list(dealId, agent)).includes("organizations/"), "the list never carries where a file is stored");
      assert.ok((await act(sdk.getDealDocument, owner, dealId, id)).document.storagePath);
      for (const who of outsiders) {
        await assert.rejects(() => list(dealId, who), noDeal);
        await assert.rejects(() => server(sdk.dealChecklist, { ...who, dealId }), noDeal);
        await assert.rejects(() => create(dealId, who, file()), noDeal);
        for (const operation of [sdk.getDealDocument, sdk.recordDealDocumentOpened, sdk.removeDealDocument]) await assert.rejects(() => act(operation, who, dealId, id), noDeal);
        await assert.rejects(() => server(sdk.markDealDocumentNotNeeded, { ...who, dealId, item: "NOC", reason: "x" }), noDeal);
      }
      // A file is reached only through its own deal.
      const other = await newDeal();
      assert.equal((await act(sdk.getDealDocument, owner, other, id)).document, null);
      await assert.rejects(() => act(sdk.removeDealDocument, owner, other, id), changed);
    });

    it("a colleague with only a share sees the checklist and no file", async () => {
      const dealId = await newDeal(), id = await upload(dealId, agent, { item: "BUYER_ID", identity: true, fileName: "passport.pdf" }), feeId = randomUUID();
      const fee = { organizationId: f.orgA, dealId, payer: "BUYER", baseMinor: "100", amountMinor: "100", vatBps: 0, vatMinor: "0", partnerMinor: "0", agentsMinor: "10", agencyMinor: "90", createdByUid: "owner-a", updatedByUid: "owner-a" };
      await admin("mutation ($fee: DealFee_Data!, $share: DealShare_Data!) @transaction { dealFee_insert(data: $fee) dealShare_insert(data: $share) }", { fee: { ...fee, id: feeId }, share: { organizationId: f.orgA, dealId, feeId, membershipId: f.memberManagerA, shareBps: 1000, amountMinor: "10" } });
      const seen = await server(sdk.dealChecklist, { ...manager, dealId });
      assert.deepEqual(seen.received, [{ item: "BUYER_ID" }]); assert.doesNotMatch(JSON.stringify(seen), /passport|organizations/);
      await assert.rejects(() => list(dealId, manager), noDeal);
      for (const operation of [sdk.getDealDocument, sdk.recordDealDocumentOpened, sdk.removeDealDocument]) await assert.rejects(() => act(operation, manager, dealId, id), noDeal);
      await assert.rejects(() => create(dealId, manager, file()), noDeal);
    });

    it("an agent who loses the deal loses its files at once, even halfway through an upload", async () => {
      const dealId = await newDeal(), id = await upload(dealId), late = file();
      await create(dealId, agent, late);
      await admin("mutation ($o: UUID!, $id: UUID!, $m: UUID!) { deal_update(key: {organizationId: $o, id: $id}, data: {responsibleMembershipId: $m}) }", { o: f.orgA, id: dealId, m: f.memberManagerA });
      await assert.rejects(() => list(dealId, agent), noDeal);
      await assert.rejects(() => act(sdk.getDealDocument, agent, dealId, id), noDeal);
      await assert.rejects(() => act(sdk.activateDealDocument, agent, dealId, late.id), noDeal);
      await act(sdk.discardDealDocument, agent, dealId, late.id); assert.equal((await statusOf(late.id)).status, "DELETED");
      assert.equal((await list(dealId, manager)).length, 1, "the new agent has them");
    });

    it("opening an identity document is recorded with who and which", async () => {
      const dealId = await newDeal(), id = await upload(dealId, agent, { item: "SELLER_ID", identity: true });
      await act(sdk.recordDealDocumentOpened, agent, dealId, id); await act(sdk.recordDealDocumentOpened, owner, dealId, id);
      const rows = await audits(dealId, "DEAL_DOCUMENT_OPENED");
      assert.deepEqual(rows.map(row => [row.actorUid, uuid(row.metadata.documentId), row.metadata.item]), [["agent-a", uuid(id), "SELLER_ID"], ["owner-a", uuid(id), "SELLER_ID"]]);
      await act(sdk.removeDealDocument, owner, dealId, id);
      await assert.rejects(() => act(sdk.recordDealDocumentOpened, owner, dealId, id), changed, "a removed file cannot be opened");
      assert.ok(!(await events(dealId)).some(([kind]) => kind.includes("OPEN")), "openings are for the audit log, not the deal's history");
    });

    it("an agent removes and restores only their own files, while the deal is open", async () => {
      const dealId = await newDeal(), own = await upload(dealId), theirs = await upload(dealId, owner);
      await act(sdk.removeDealDocument, agent, dealId, own);
      assert.deepEqual((await server(sdk.dealChecklist, { ...agent, dealId })).received, [{ item: "FORM_F" }], "the owner's file still counts");
      await assert.rejects(() => act(sdk.removeDealDocument, agent, dealId, own), changed);
      await act(sdk.restoreDealDocument, agent, dealId, own);
      await assert.rejects(() => act(sdk.removeDealDocument, agent, dealId, theirs), forbiddenFile);
      await act(sdk.removeDealDocument, owner, dealId, theirs);
      await assert.rejects(() => act(sdk.restoreDealDocument, agent, dealId, theirs), forbiddenFile);
      await admin("mutation ($o: UUID!, $id: UUID!) { deal_update(key: {organizationId: $o, id: $id}, data: {status: WON, stage: TRANSFERRED}) }", { o: f.orgA, id: dealId });
      await assert.rejects(() => act(sdk.removeDealDocument, agent, dealId, own), forbiddenFile);
      await act(sdk.removeDealDocument, owner, dealId, own);
      await upload(dealId, agent, { item: "NEW_TITLE_DEED" });
      assert.deepEqual((await audits(dealId, "DEAL_DOCUMENT_CHANGED")).map(row => row.metadata.change), ["ADDED", "ADDED", "REMOVED", "RESTORED", "REMOVED", "REMOVED", "ADDED"]);
    });

    it("only owners and administrators delete for good, only what was removed, and the reason is kept", async () => {
      const dealId = await newDeal(), id = await upload(dealId, agent, { item: "OTHER", label: "Power of attorney" }), reason = "Wrong client's file";
      await assert.rejects(() => act(sdk.startDealDocumentDeletion, owner, dealId, id, { reason }), changed, "remove it first");
      await act(sdk.removeDealDocument, agent, dealId, id);
      // The owner of another company is an owner only there, where this file does not exist; everyone else lacks the role.
      const refusal = who => who === ownerB ? changed : adminOnly;
      for (const who of [agent, ...outsiders]) await assert.rejects(() => act(sdk.startDealDocumentDeletion, who, dealId, id, { reason }), refusal(who));
      assert.equal((await statusOf(id)).status, "REMOVED", "no refused attempt changed it");
      await assert.rejects(() => act(sdk.finishDealDocumentDeletion, owner, dealId, id), changed);
      await act(sdk.startDealDocumentDeletion, owner, dealId, id, { reason });
      await assert.rejects(() => act(sdk.restoreDealDocument, owner, dealId, id), changed, "too late to restore");
      for (const who of [agent, ...outsiders]) await assert.rejects(() => act(sdk.finishDealDocumentDeletion, who, dealId, id), refusal(who));
      await act(sdk.startDealDocumentDeletion, owner, dealId, id, { reason });
      await act(sdk.finishDealDocumentDeletion, owner, dealId, id);
      assert.deepEqual(await statusOf(id), { status: "DELETED", fileName: "", label: null, deleteReason: reason });
      assert.equal((await list(dealId)).length, 0);
      assert.equal((await audits(dealId, "DEAL_DOCUMENT_CHANGED")).find(row => row.metadata.change === "DELETION_STARTED").metadata.reason, reason);
      assert.deepEqual((await events(dealId)).at(-1), ["DOCUMENT_DELETED", { item: "OTHER" }]);
    });

    it("marks a paper as not needed once, with a reason, and takes it back", async () => {
      const dealId = await newDeal(), v = { ...agent, dealId, item: "NOC" };
      await assert.rejects(() => server(sdk.markDealDocumentNeeded, v), changed);
      await server(sdk.markDealDocumentNotNeeded, { ...v, reason: "No service charges" });
      await server(sdk.markDealDocumentNotNeeded, { ...v, reason: "The developer confirmed" });
      const { marks } = await server(sdk.dealChecklist, { ...agent, dealId });
      assert.deepEqual(marks.map(row => [row.item, row.reason]), [["NOC", "The developer confirmed"]]);
      await server(sdk.markDealDocumentNeeded, v);
      assert.equal((await server(sdk.dealChecklist, { ...agent, dealId })).marks.length, 0);
      assert.deepEqual((await events(dealId)).map(([, metadata]) => metadata.notNeeded), [true, true, false]);
    });

    it("a deal holds at most 60 files, and a file path is used once", async () => {
      const dealId = await newDeal(), rows = Array.from({ length: 59 }, () => ({ organizationId: f.orgA, dealId, uploadedByUid: "agent-a", status: "ACTIVE", ...file() }));
      await admin("mutation ($data: [DealDocument_Data!]!) { dealDocument_insertMany(data: $data) }", { data: rows });
      await assert.rejects(() => create(dealId, agent, file({ storagePath: rows[0].storagePath })));
      const last = await upload(dealId);
      await assert.rejects(() => create(dealId, agent, file()), /DEAL_DOCUMENT_LIMIT/);
      await act(sdk.removeDealDocument, owner, dealId, last);
      await assert.rejects(() => create(dealId, agent, file()), /DEAL_DOCUMENT_LIMIT/, "a removed file still counts");
    });
  });
}
