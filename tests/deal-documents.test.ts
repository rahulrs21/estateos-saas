import assert from "node:assert/strict";
import test from "node:test";
import { readBoundedBody } from "../src/lib/http/file-upload";
import { canRemoveDocument, checklistFor, checklistState, DOCUMENT_ITEMS, DOCUMENT_LABELS, formatFileSize, inChecklist, isIdentityItem, missingDocuments, missingMessage, needsDocumentCheck } from "../src/modules/deals/documents";
import { DEAL_EVENT_KINDS, DEAL_TYPES, describeEvent, lastStage, STAGES_BY_TYPE } from "../src/modules/deals/model";

test("every kind of deal has a paper for each of its stages, once, with a name", () => {
  for (const type of DEAL_TYPES) {
    const list = checklistFor(type), items = list.map(entry => entry.item);
    assert.equal(new Set(items).size, items.length);
    for (const stage of STAGES_BY_TYPE[type]) assert.ok(list.some(entry => entry.stage === stage), `${type} ${stage}`);
    assert.ok(list.every(entry => entry.stage === null || STAGES_BY_TYPE[type].includes(entry.stage)));
    assert.ok(!items.includes("OTHER"));
  }
  for (const item of DOCUMENT_ITEMS) assert.ok(DOCUMENT_LABELS[item]);
  assert.ok(inChecklist("READY_SALE", "FORM_F")); assert.ok(!inChecklist("RENTAL", "FORM_F"));
});

test("passports and Emirates IDs count as identity documents, contracts do not", () => {
  assert.deepEqual(DOCUMENT_ITEMS.filter(isIdentityItem), ["BUYER_ID", "SELLER_ID", "TENANT_ID", "LANDLORD_ID", "OWNER_IDS"]);
});

test("an item is received, not needed or missing; a company's papers are never missing", () => {
  const noc = { item: "NOC", stage: "NOC_RECEIVED" } as const, licence = { item: "TRADE_LICENCE", stage: null } as const;
  assert.equal(checklistState(noc, [], []), "MISSING");
  assert.equal(checklistState(noc, [], ["NOC"]), "NOT_NEEDED");
  assert.equal(checklistState(noc, ["NOC"], ["NOC"]), "RECEIVED");
  assert.equal(checklistState(licence, [], []), "OPTIONAL");
});

test("a stage needs its own papers and those before it", () => {
  assert.deepEqual(missingDocuments("RENTAL", "OFFER", [], []), ["TENANT_ID", "LANDLORD_ID", "TITLE_DEED"]);
  assert.deepEqual(missingDocuments("RENTAL", "CONTRACT_SIGNED", ["TENANT_ID", "TENANCY_CONTRACT"], ["TITLE_DEED"]), ["LANDLORD_ID", "CHEQUE_COPIES"]);
  for (const type of DEAL_TYPES) {
    const all = checklistFor(type).filter(entry => entry.stage).map(entry => entry.item);
    assert.deepEqual(missingDocuments(type, lastStage(type), [], []), all);
    assert.deepEqual(missingDocuments(type, lastStage(type), all, []), []);
    assert.deepEqual(missingDocuments(type, lastStage(type), [], all), []);
  }
  assert.equal(missingMessage("NOC_RECEIVED", ["FORM_F", "NOC"]), "Missing for NOC received: Form F, Developer NOC.");
  assert.ok(needsDocumentCheck("READY_SALE", "OFFER", "FORM_F_SIGNED")); assert.ok(!needsDocumentCheck("READY_SALE", "NOC_RECEIVED", "OFFER"));
});

test("an agent removes only their own upload, and only while the deal is open", () => {
  const agent = { administers: false, responsible: true, uid: "a" }, open = { open: true };
  assert.ok(canRemoveDocument(agent, open, { uploadedBy: "a" }));
  assert.ok(!canRemoveDocument(agent, open, { uploadedBy: "b" }));
  assert.ok(!canRemoveDocument(agent, { open: false }, { uploadedBy: "a" }));
  assert.ok(!canRemoveDocument({ ...agent, responsible: false }, open, { uploadedBy: "a" }));
  assert.ok(canRemoveDocument({ administers: true, responsible: false, uid: "o" }, { open: false }, { uploadedBy: "a" }));
});

test("the history names the paper, never the file, and every kind of entry has words", () => {
  for (const kind of DEAL_EVENT_KINDS) assert.ok(describeEvent({ kind, metadata: {} }).title);
  const added = describeEvent({ kind: "DOCUMENT_ADDED", metadata: { item: "FORM_F", fileName: "secret.pdf" } });
  assert.deepEqual(added, { title: "Document added", detail: "Form F." });
  assert.deepEqual(describeEvent({ kind: "CHECKLIST_CHANGED", metadata: { item: "NOC", notNeeded: true } }), { title: "Document marked not needed", detail: "Developer NOC." });
  assert.equal(describeEvent({ kind: "CHECKLIST_CHANGED", metadata: { item: "NOC", notNeeded: false } }).title, "Document needed again");
  assert.equal(describeEvent({ kind: "DOCUMENT_ADDED", metadata: { item: "SOMETHING" } }).detail, null);
});

test("file sizes read naturally", () => {
  assert.equal(formatFileSize(10), "1 KB"); assert.equal(formatFileSize(340_000), "332 KB"); assert.equal(formatFileSize(2_621_440), "2.5 MB");
});

test("an upload over the limit is refused, whether its length is declared or not", async () => {
  const limit = 1024 * 1024, request = (body: BodyInit, headers: Record<string, string> = {}) => new Request("https://example.test", { method: "POST", body, headers, ...({ duplex: "half" } as object) });
  const chunks = (count: number) => new ReadableStream<Uint8Array>({ start(controller) { for (let i = 0; i < count; i++) controller.enqueue(new Uint8Array(64 * 1024)); controller.close(); } });
  const tooLarge = { code: "UPLOAD_TOO_LARGE", status: 413 };
  await assert.rejects(readBoundedBody(request("x", { "content-length": String(limit + 1) }), limit), tooLarge);
  await assert.rejects(readBoundedBody(request(chunks(17)), limit), tooLarge);
  await assert.rejects(readBoundedBody(request(chunks(17), { "content-length": "5" }), limit), tooLarge);
  assert.equal((await readBoundedBody(request(chunks(16)), limit)).byteLength, limit);
});
