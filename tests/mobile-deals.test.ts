import assert from "node:assert/strict";
import { test } from "node:test";
import { DEAL_STATUSES, DEAL_TYPES, formatPrice, openStages, planMove, isRefusal, propertyStatusLabel, STAGES_BY_TYPE, type DealStage, type DealStatus } from "../src/modules/deals/model";
import type { DealCard, DealPageData, LeadDealsData } from "../src/modules/deals/types";
import { approvalSchema, createDealSchema, dealPartySchema, moveDealSchema, updateDealSchema } from "../src/modules/deals/validation";
import {
  DEAL_DECISIONS, dealAmount, dealPaperGroups, dealPapersProgress, dealPaperState, deletePaperBody, paperDetails, paperNotNeededBody, dealDecisionEffect, dealDecisionRequest, dealDecisions, dealPersonBody, dealStageChoices, dealTermsBody, dealTermsLocked, dealValues, mobileDealDetailSchema, newDealBody, newDealPerson, newDealValues,
  nextDealStage, toMobileDealDetail, toMobileDealList, toMobileLeadDeals, type DealFormValues,
} from "../src/modules/mobile/deals";

const uuid = (digit: string) => `${digit.repeat(8)}-${digit.repeat(4)}-4${digit.repeat(3)}-8${digit.repeat(3)}-${digit.repeat(12)}`;
const [org, dealId, leadId, propertyId, agentId, otherId] = ["1", "2", "3", "4", "5", "6"].map(uuid) as [string, string, string, string, string, string];
const card = (extra: Partial<DealCard> = {}): DealCard => ({
  id: dealId, reference: "D-22222222", type: "READY_SALE", status: "OPEN", stage: "OFFER", stageChangedAt: "2027-01-01T08:00:00Z", revision: 3, leadId, client: "Huda Al Kaabi", property: "P-1 · Unit 4, Marisol", propertyId,
  price: 200_000_000, currency: "AED", expectedCompletion: "2027-03-31", agentId, agent: "Sara", winRequested: false, closedAt: null, updatedAt: "2027-01-01T08:00:00Z", ...extra,
});
const file = { id: otherId, item: "FORM_F", label: null, identity: false, name: "huda-passport.pdf", contentType: "application/pdf", size: 10, uploadedBy: "Sara", uploadedAt: "2027-01-01T08:00:00Z", canRemove: true } as const;
const page = (extra: Partial<DealPageData> = {}): DealPageData => ({
  organizationId: org, administers: true, members: [{ id: agentId, name: "Sara", email: "sara@example.test" }],
  deal: {
    ...card(), propertyText: null, propertyStatus: "AVAILABLE", propertyHeld: false, deposit: 20_000_000, notes: null, lostReason: null, winRequestedBy: null, winRequestedAt: null, createdAt: "2027-01-01T08:00:00Z", createdBy: "Sara", canEdit: true,
    lead: { status: "NEGOTIATION", phone: null, email: null, canOpen: true, canLose: true }, parties: [],
    events: [{ id: otherId, kind: "STAGE_CHANGED", note: null, metadata: { from: "OFFER", to: "FORM_F_SIGNED", propertyTo: "RESERVED" }, createdAt: "2027-01-01T08:00:00Z", actor: "Sara" }],
  },
  commission: { view: "OWN", shares: [] },
  documents: { canOpen: true, items: [{ item: "FORM_F", stage: "FORM_F_SIGNED", state: "RECEIVED", reason: null, markedBy: null, files: [file] }, { item: "NOC", stage: "NOC_RECEIVED", state: "MISSING", reason: null, markedBy: null, files: [] }], others: [], removed: [], unfinished: [] },
  ...extra,
});

test("a deal reaches the phone in words, without emails of colleagues or raw history", () => {
  const sent = toMobileDealDetail(page(), propertyStatusLabel);
  assert.deepEqual(sent.events[0], { id: otherId, title: "Moved to Form F signed", detail: "From Offer. The property is now Reserved.", note: null, createdAt: "2027-01-01T08:00:00Z", actor: "Sara" });
  assert.deepEqual(sent.documents.items.map(row => [row.name, row.state, row.files.map(each => each.title)]), [["Form F", "RECEIVED", ["Form F"]], ["Developer NOC", "MISSING", []]]);
  assert.equal(sent.deal.propertyNote, "Available. It is reserved when the deal leaves Offer.");
  const text = JSON.stringify(sent);
  for (const hidden of ["sara@example.test", "metadata", "storagePath"]) assert.ok(!text.includes(hidden), hidden);
  assert.deepEqual(mobileDealDetailSchema.parse(JSON.parse(text)), sent, "the phone reads exactly what is sent");
});

test("papers are counted for the stage the deal is at, and a colleague with a share gets no files", () => {
  const { documents } = toMobileDealDetail(page(), propertyStatusLabel);
  const at = (stage: DealStage) => dealPapersProgress(documents, { type: "READY_SALE", stage });
  assert.deepEqual(at("OFFER"), { received: 1, needed: 2, missing: [] });
  assert.deepEqual(at("NOC_RECEIVED").missing, ["Developer NOC"]);
  assert.deepEqual(dealPaperGroups(documents).map(group => [group.title, group.items.length]), [["Form F signed", 1], ["NOC received", 1]]);
  assert.equal(dealPaperState({ state: "NOT_NEEDED", reason: "Cash buyer", markedBy: "Sara" }), "Not needed: Cash buyer (Sara)");
  const shared = toMobileDealDetail(page({ documents: { canOpen: false, items: [{ item: "FORM_F", stage: "FORM_F_SIGNED", state: "RECEIVED", reason: null, markedBy: null, files: [] }], others: [], removed: [], unfinished: [] } }), propertyStatusLabel);
  assert.equal(JSON.stringify(shared).includes("passport"), false);
});

test("papers ask for what the server asks for", () => {
  assert.deepEqual(paperNotNeededBody("NOC", " Not in a community "), { ok: true, body: { needed: false, item: "NOC", reason: "Not in a community" } });
  assert.equal(paperNotNeededBody("NOC", "no").ok, false);
  assert.equal(deletePaperBody("").ok, false);
  assert.equal(paperDetails("OTHER", "  ").ok, false);
  assert.equal(paperDetails("OTHER", "Power of attorney", true).ok, true);
  assert.equal(paperDetails("FORM_F").ok, true);
});

test("an agent's answer holds only their own share, never the company's fee", () => {
  const sent = toMobileDealDetail(page({ administers: false, commission: { view: "OWN", shares: [{ id: otherId, amount: 1_000_000, status: "DUE", paidOn: null }] } }), propertyStatusLabel);
  assert.deepEqual(sent.commission, { view: "OWN", shares: [{ id: otherId, amount: 1_000_000, status: "DUE" }] });
});

test("the list knows whether another page follows", () => {
  const list = (pageNumber: number, total: number) => toMobileDealList({ organizationId: org, administers: true, members: [], view: "list", type: "READY_SALE", filters: { type: "", status: "", due: "", agent: "", search: "" }, deals: [card()], page: pageNumber, pageSize: 25, total, boardFull: false });
  assert.equal(list(1, 25).hasMore, false);
  assert.equal(list(1, 26).hasMore, true);
  assert.equal(list(2, 50).hasMore, false);
});

test("the stages and decisions offered are those the rules allow", () => {
  const now = { lead: { status: "NEGOTIATION", archived: false }, property: null, listings: [], otherOpenDeals: 0, otherWonDeals: 0 };
  for (const type of DEAL_TYPES) for (const status of DEAL_STATUSES) for (const stage of STAGES_BY_TYPE[type]) {
    if (status === "OPEN" && !openStages(type).includes(stage)) continue;
    const state = { type, stage, status, propertyHeld: false, heldListingIds: [], leadClosed: false };
    const allowed = (move: Parameters<typeof planMove>[1]) => !isRefusal(planMove(state, move, now));
    const deal = { ...state, winRequested: false, canEdit: true };
    assert.deepEqual(dealStageChoices(deal), STAGES_BY_TYPE[type].filter((to: DealStage) => allowed({ kind: "STAGE", stage: to })), `${type} ${status} ${stage}`);
    const next = nextDealStage(deal);
    assert.ok(next === null || dealStageChoices(deal).includes(next));
    const owner = dealDecisions(deal, true);
    assert.equal(owner.includes("WIN"), allowed({ kind: "WIN" }));
    assert.equal(owner.includes("LOSE"), allowed({ kind: "LOSE", loseLead: false }));
    assert.equal(owner.includes("REOPEN"), allowed({ kind: "REOPEN" }));
  }
});

test("only owners and administrators win, decline and reopen; a colleague with a share changes nothing", () => {
  const at = (status: DealStatus, winRequested = false, canEdit = true) => ({ type: "READY_SALE" as const, stage: "NOC_RECEIVED" as const, status, winRequested, canEdit });
  assert.deepEqual(dealDecisions(at("OPEN"), false), ["REQUEST", "LOSE"]);
  assert.deepEqual(dealDecisions(at("OPEN", true), false), ["LOSE"], "already asked");
  assert.deepEqual(dealDecisions(at("OPEN", true), true), ["WIN", "DECLINE", "LOSE"]);
  assert.deepEqual(dealDecisions(at("WON"), false), []);
  assert.deepEqual(dealDecisions(at("LOST"), true), ["REOPEN"]);
  assert.deepEqual(dealDecisions(at("OPEN", false, false), false), []);
  assert.deepEqual(dealStageChoices(at("OPEN", false, false)), []);
  assert.equal(nextDealStage(at("OPEN", false, false)), null);
});

test("every decision sends what the server accepts, and falling through needs a reason", () => {
  for (const decision of DEAL_DECISIONS) {
    const request = dealDecisionRequest(decision, 3, { reason: "PAPERWORK", note: "  Later ", loseLead: true, acceptMissing: true });
    assert.ok(request.ok);
    (request.path === "approval" ? approvalSchema : moveDealSchema).parse(request.body);
    assert.ok(dealDecisionEffect(card(), decision));
  }
  assert.deepEqual(dealDecisionRequest("LOSE", 3, { reason: null, note: "", loseLead: false, acceptMissing: false }), { ok: false, message: "Choose why the deal fell through." });
  assert.match(dealDecisionEffect(card(), "WIN"), /Transferred at AED 2,000,000, and the lead becomes Won\. The property becomes Sold\./);
  assert.match(dealDecisionEffect(card({ type: "RENTAL", propertyId: null }), "WIN"), /a year, and the lead becomes Won\.$/);
});

const leadDeals = (extra: Partial<LeadDealsData> = {}) => toMobileLeadDeals({
  organizationId: org, administers: true, members: [{ id: agentId, name: "Sara", email: "sara@example.test" }], leadId, leadName: "Huda", leadStatus: "QUALIFIED", blocked: null,
  suggestion: { type: "OFF_PLAN_SALE", price: 281_000_050, agentId, property: { id: propertyId, label: "P-1", detail: "Available", status: "AVAILABLE", price: 281_000_050, offPlan: true } }, deals: [card()], ...extra,
});

test("a new deal starts from the lead's suggestion and is accepted by the server", () => {
  const form = newDealBody(newDealValues(leadDeals()), leadDeals());
  assert.ok(form.ok);
  const saved = createDealSchema.parse(form.body);
  assert.deepEqual([saved.leadId, saved.propertyId, saved.propertyText, saved.price, saved.responsibleMembershipId, saved.deposit], [leadId, propertyId, null, 281_000_050, agentId, null]);
  const agent = leadDeals({ administers: false, members: [] });
  const own = newDealBody(newDealValues(agent), agent);
  assert.ok(own.ok && own.body.responsibleMembershipId === null, "an agent cannot name someone else");
});

test("the form points at what the server would refuse", () => {
  const wrong = (changes: Partial<DealFormValues>) => {
    const form = newDealBody({ ...newDealValues(leadDeals()), ...changes }, leadDeals());
    return form.ok ? null : Object.keys(form.fieldErrors);
  };
  assert.deepEqual(wrong({ price: "" }), ["price"]);
  assert.deepEqual(wrong({ price: "0" }), ["price"]);
  assert.deepEqual(wrong({ property: null, propertyText: " " }), ["propertyText"]);
  assert.deepEqual(wrong({ price: "100", deposit: "200" }), ["deposit"]);
  assert.deepEqual(wrong({ completion: "31/03/2027" }), ["completion"]);
  assert.equal(wrong({ property: null, propertyText: "Villa 9, Arabian Ranches" }), null);
});

test("editing keeps every amount and date as it was", () => {
  const { deal } = toMobileDealDetail(page(), propertyStatusLabel);
  const form = dealTermsBody(dealValues(deal), deal.revision);
  assert.ok(form.ok);
  const saved = updateDealSchema.parse(form.body);
  assert.deepEqual([saved.revision, saved.price, saved.deposit, saved.expectedCompletion, saved.propertyId, saved.type], [3, 200_000_000, 20_000_000, "2027-03-31", propertyId, "READY_SALE"]);
  assert.equal(dealTermsLocked({ stage: "OFFER" }), false);
  assert.equal(dealTermsLocked({ stage: "NOC_RECEIVED" }), true);
});

test("a person needs a name and a working email", () => {
  const person = newDealPerson("RENTAL");
  assert.equal(person.role, "LANDLORD");
  assert.ok(!dealPersonBody(person).ok);
  const wrong = dealPersonBody({ ...person, name: "Omar", email: "omar" });
  assert.ok(!wrong.ok && wrong.fieldErrors.email);
  const right = dealPersonBody({ ...person, name: "Omar", email: " omar@example.test " });
  assert.ok(right.ok);
  assert.equal(dealPartySchema.parse(right.body).email, "omar@example.test");
});

test("a rent is shown per year", () => {
  assert.equal(dealAmount(card()), formatPrice(200_000_000));
  assert.equal(dealAmount(card({ type: "RENTAL", price: 12_000_000 })), "AED 120,000 a year");
});
