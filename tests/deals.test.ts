import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEAL_EVENT_KINDS, DEAL_STAGE_LABELS, DEAL_TYPES, dealReference, describeEvent, formatPrice, isRefusal, lastStage, openStages, parsePrice, planCreate, planMove, shortPrice, STAGES_BY_TYPE,
  type DealMove, type DealPlan, type DealState,
} from "../src/modules/deals/model";
import { createDealSchema, dealPartySchema, moveDealSchema, updateDealSchema } from "../src/modules/deals/validation";

const deal = (changes: Partial<DealState> = {}): DealState => ({ type: "READY_SALE", stage: "OFFER", status: "OPEN", propertyHeld: false, heldListingIds: [], leadClosed: false, ...changes });
const now = (changes: Partial<Parameters<typeof planMove>[2]> = {}): Parameters<typeof planMove>[2] => ({
  lead: { status: "NEGOTIATION", archived: false }, property: { status: "AVAILABLE", archived: false },
  listings: [{ id: "sale", purpose: "SALE", status: "ACTIVE" }, { id: "rent", purpose: "RENT", status: "ACTIVE" }, { id: "draft", purpose: "SALE", status: "DRAFT" }], otherOpenDeals: 0, otherWonDeals: 0, ...changes,
});
function plan(state: DealState, move: DealMove, at = now()): DealPlan {
  const result = planMove(state, move, at);
  assert.ok(!isRefusal(result), isRefusal(result) ? result.refused : "");
  return result as DealPlan;
}
function refused(state: DealState, move: DealMove, at = now()) {
  const result = planMove(state, move, at);
  assert.ok(isRefusal(result), "expected a refusal");
  return (result as { refused: string }).refused;
}
const held = (changes: Partial<DealState> = {}) => deal({ stage: "FORM_F_SIGNED", propertyHeld: true, heldListingIds: ["sale"], ...changes });
const reserved = { property: { status: "RESERVED", archived: false }, listings: [{ id: "sale", purpose: "SALE" as const, status: "UNDER_OFFER" }] };

describe("deal stages", () => {
  it("gives each type the agreed stages, starting at Offer, and a last stage that only winning reaches", () => {
    assert.deepEqual(STAGES_BY_TYPE.OFF_PLAN_SALE.map(stage => DEAL_STAGE_LABELS[stage]), ["Offer", "Reserved", "SPA signed", "Registered (Oqood)"]);
    assert.deepEqual(STAGES_BY_TYPE.READY_SALE.map(stage => DEAL_STAGE_LABELS[stage]), ["Offer", "Form F signed", "NOC received", "Transferred"]);
    assert.deepEqual(STAGES_BY_TYPE.RENTAL.map(stage => DEAL_STAGE_LABELS[stage]), ["Offer", "Contract signed", "Ejari registered"]);
    for (const type of DEAL_TYPES) {
      assert.equal(STAGES_BY_TYPE[type][0], "OFFER");
      assert.ok(!openStages(type).includes(lastStage(type)));
      assert.match(refused(deal({ type, stage: openStages(type)[1], propertyHeld: false }), { kind: "STAGE", stage: lastStage(type) }), /marking the deal won/);
    }
  });
  it("refuses another type's stage, the same stage and any move of a closed deal", () => {
    assert.match(refused(deal(), { kind: "STAGE", stage: "SPA_SIGNED" }), /stage of this kind/);
    assert.match(refused(deal(), { kind: "STAGE", stage: "OFFER" }), /already in this stage/);
    for (const status of ["WON", "LOST"] as const) for (const move of [{ kind: "STAGE", stage: "NOC_RECEIVED" }, { kind: "WIN" }, { kind: "LOSE", loseLead: false }] as DealMove[]) assert.match(refused(deal({ status }), move), /closed/);
    assert.match(refused(deal(), { kind: "REOPEN" }), /already open/);
  });
});

describe("creating a deal from a lead", () => {
  it("moves an open lead to Negotiation and leaves a Won lead alone", () => {
    assert.deepEqual(planCreate({ status: "CONTACTED", archived: false }), { lead: { from: "CONTACTED", to: "NEGOTIATION" } });
    for (const status of ["NEGOTIATION", "WON", "CONVERTED"]) assert.deepEqual(planCreate({ status, archived: false }), { lead: null });
  });
  it("refuses a Lost or archived lead", () => {
    assert.ok(isRefusal(planCreate({ status: "LOST", archived: false })));
    assert.ok(isRefusal(planCreate({ status: "NEW", archived: true })));
  });
});

describe("the property while a deal moves", () => {
  it("is reserved on leaving Offer, with only the active listings for the same purpose under offer", () => {
    const sale = plan(deal(), { kind: "STAGE", stage: "FORM_F_SIGNED" });
    assert.deepEqual([sale.property, sale.listings, sale.propertyHeld, sale.heldListingIds], [{ from: "AVAILABLE", to: "RESERVED" }, { ids: ["sale"], from: "ACTIVE", to: "UNDER_OFFER" }, true, ["sale"]]);
    assert.deepEqual(plan(deal({ type: "RENTAL" }), { kind: "STAGE", stage: "CONTRACT_SIGNED" }).heldListingIds, ["rent"]);
    const typed = plan(deal(), { kind: "STAGE", stage: "NOC_RECEIVED" }, now({ property: null, listings: [] }));
    assert.deepEqual([typed.property, typed.listings, typed.propertyHeld], [null, null, false], "a typed-in property changes nothing in inventory");
  });
  it("cannot be reserved when it is not Available, or has too many active listings", () => {
    const many = Array.from({ length: 5 }, (_, index) => ({ id: `l${index}`, purpose: "SALE" as const, status: "ACTIVE" }));
    assert.match(refused(deal(), { kind: "STAGE", stage: "FORM_F_SIGNED" }, now({ listings: many })), /more than 4 active listings/);
    for (const status of ["RESERVED", "SOLD", "RENTED", "INACTIVE", "DRAFT"]) assert.match(refused(deal(), { kind: "STAGE", stage: "FORM_F_SIGNED" }, now({ property: { status, archived: false } })), /cannot be reserved/);
    assert.match(refused(deal(), { kind: "STAGE", stage: "FORM_F_SIGNED" }, now({ property: { status: "AVAILABLE", archived: true } })), /archived/);
  });
  it("is not touched again between two later stages", () => {
    const next = plan(held(), { kind: "STAGE", stage: "NOC_RECEIVED" }, now(reserved));
    assert.deepEqual([next.property, next.listings, next.propertyHeld, next.heldListingIds], [null, null, true, ["sale"]]);
  });
  it("is given back when the deal returns to Offer or falls through", () => {
    for (const move of [{ kind: "STAGE", stage: "OFFER" }, { kind: "LOSE", loseLead: false }] as DealMove[]) {
      const back = plan(held(), move, now(reserved));
      assert.deepEqual([back.property, back.listings, back.propertyHeld, back.heldListingIds, back.propertyLeftAs], [{ from: "RESERVED", to: "AVAILABLE" }, { ids: ["sale"], from: "UNDER_OFFER", to: "ACTIVE" }, false, [], null]);
    }
    assert.equal(plan(deal(), { kind: "LOSE", loseLead: false }, now(reserved)).property, null, "a deal that never reserved it does not free another deal's unit");
  });
  it("becomes Sold or Rented when the deal is won", () => {
    const sold = plan(held(), { kind: "WIN" }, now(reserved));
    assert.deepEqual([sold.status, sold.stage, sold.property, sold.listings], ["WON", "TRANSFERRED", { from: "RESERVED", to: "SOLD" }, { ids: ["sale"], from: "UNDER_OFFER", to: "SOLD" }]);
    const rented = plan(held({ type: "RENTAL", stage: "CONTRACT_SIGNED", heldListingIds: ["rent"] }), { kind: "WIN" }, now({ property: reserved.property, listings: [{ id: "rent", purpose: "RENT", status: "UNDER_OFFER" }] }));
    assert.deepEqual([rented.stage, rented.property?.to, rented.listings?.to], ["EJARI_REGISTERED", "RENTED", "RENTED"]);
  });
  it("is never overwritten when a person changed it by hand, and the deal says so", () => {
    const changed = now({ property: { status: "INACTIVE", archived: false }, listings: [{ id: "sale", purpose: "SALE", status: "PAUSED" }] });
    for (const move of [{ kind: "LOSE", loseLead: false }, { kind: "WIN" }] as DealMove[]) {
      const result = plan(held(), move, changed);
      assert.deepEqual([result.property, result.listings, result.propertyLeftAs], [null, null, "INACTIVE"]);
    }
    assert.equal(plan(held(), { kind: "WIN" }, now({ ...reserved, property: { status: "SOLD", archived: false } })).propertyLeftAs, null, "already Sold is not a surprise");
  });
});

describe("the lead when a deal closes or reopens", () => {
  it("becomes Won with the deal, unless it is Won already", () => {
    assert.deepEqual(plan(held(), { kind: "WIN" }, now(reserved)).lead, { from: "NEGOTIATION", to: "WON" });
    const already = plan(held(), { kind: "WIN" }, now({ ...reserved, lead: { status: "WON", archived: false } }));
    assert.deepEqual([already.lead, already.leadClosed], [null, false]);
  });
  it("cannot be won from the Offer stage", () => assert.match(refused(deal(), { kind: "WIN" }), /past Offer/));
  it("becomes Lost only when asked, and never while another deal is open", () => {
    assert.equal(plan(deal(), { kind: "LOSE", loseLead: false }).lead, null);
    assert.deepEqual(plan(deal(), { kind: "LOSE", loseLead: true }).lead, { from: "NEGOTIATION", to: "LOST" });
    assert.match(refused(deal(), { kind: "LOSE", loseLead: true }, now({ otherOpenDeals: 1 })), /another open deal/);
    assert.equal(plan(deal(), { kind: "LOSE", loseLead: true }, now({ lead: { status: "WON", archived: false } })).lead, null, "a Won lead is not made Lost");
  });
  it("returns to Negotiation on reopening only when this deal closed it", () => {
    const won = held({ status: "WON", stage: "TRANSFERRED", leadClosed: true });
    const at = now({ lead: { status: "WON", archived: false }, property: { status: "SOLD", archived: false }, listings: [{ id: "sale", purpose: "SALE", status: "SOLD" }] });
    const reopened = plan(won, { kind: "REOPEN" }, at);
    assert.deepEqual([reopened.status, reopened.stage, reopened.lead, reopened.property, reopened.listings, reopened.propertyHeld],
      ["OPEN", "NOC_RECEIVED", { from: "WON", to: "NEGOTIATION" }, { from: "SOLD", to: "RESERVED" }, { ids: ["sale"], from: "SOLD", to: "UNDER_OFFER" }, true]);
    assert.equal(plan({ ...won, leadClosed: false }, { kind: "REOPEN" }, at).lead, null);
    assert.equal(plan(won, { kind: "REOPEN" }, { ...at, otherWonDeals: 1 }).lead, null, "another won deal keeps the lead Won");
    const lost = plan(deal({ status: "LOST", stage: "NOC_RECEIVED", leadClosed: true }), { kind: "REOPEN" }, now({ lead: { status: "LOST", archived: false } }));
    assert.deepEqual([lost.stage, lost.property, lost.lead?.to], ["OFFER", null, "NEGOTIATION"], "a deal that fell through starts again at Offer and holds nothing");
  });
});

describe("money, references and history", () => {
  it("reads amounts to whole fils and refuses anything else", () => {
    assert.deepEqual([parsePrice("2,000,000"), parsePrice("1250.5"), parsePrice("0")], [200_000_000, 125_050, 0]);
    for (const value of ["", "-5", "1.234", "two", "99999999999"]) assert.equal(parsePrice(value), null, value);
    assert.deepEqual([formatPrice(200_000_000), formatPrice(125_050), shortPrice(245_000_000)], ["AED 2,000,000", "AED 1,250.50", "AED 2.45M"]);
  });
  it("gives a short reference and words for every history entry", () => {
    assert.equal(dealReference("4f2a91c0-0000-4000-8000-000000000001"), "D-4F2A91C0");
    for (const kind of DEAL_EVENT_KINDS) assert.ok(describeEvent({ kind, metadata: {} }).title);
    assert.equal(describeEvent({ kind: "STAGE_CHANGED", metadata: { from: "OFFER", to: "RESERVED", propertyTo: "RESERVED" } }).detail, "From Offer. The property is now Reserved.");
    assert.match(describeEvent({ kind: "LOST", metadata: { reason: "FINANCE_REFUSED", propertyLeftAs: "SOLD" } }).detail ?? "", /finance refused\. The property was left Sold/);
  });
});

describe("deal input", () => {
  const leadId = "4F2A91C0-0000-4000-8000-000000000001", base = { leadId, type: "READY_SALE", propertyId: "", propertyText: " Marina 1204 ", price: "2,000,000", deposit: "", expectedCompletion: "", notes: "" };
  it("accepts a typed-in property and cleans the values", () => {
    const value = createDealSchema.parse(base);
    assert.deepEqual([value.leadId, value.propertyId, value.propertyText, value.price, value.deposit, value.expectedCompletion, value.responsibleMembershipId], [leadId.toLowerCase(), null, "Marina 1204", 200_000_000, null, null, null]);
    assert.equal(createDealSchema.parse({ ...base, propertyId: leadId }).propertyText, null, "an inventory property replaces the typed one");
  });
  it("needs a property and a price, and keeps the deposit within the price", () => {
    for (const change of [{ propertyText: "" }, { price: "0" }, { price: "abc" }, { deposit: "3,000,000" }, { expectedCompletion: "2027-02-31" }, { type: "GIFT" }, { organizationId: leadId }]) assert.equal(createDealSchema.safeParse({ ...base, ...change }).success, false, JSON.stringify(change));
    const { leadId: ignored, ...terms } = base; void ignored;
    assert.equal(updateDealSchema.safeParse({ ...terms, revision: 0 }).success, false);
    const fields = (input: unknown) => createDealSchema.safeParse(input).error?.issues.map(issue => issue.path.join(".")).sort();
    assert.deepEqual(fields({ ...base, propertyText: "", price: "" }), ["price", "propertyText"], "every problem is reported at once");
    assert.deepEqual(fields({ ...base, propertyText: "", deposit: "3,000,000" }), ["deposit", "propertyText"]);
    assert.deepEqual([createDealSchema.safeParse(null).success, createDealSchema.safeParse("x").success], [false, false]);
  });
  it("needs a reason to close a deal as fallen through, and a name for a person", () => {
    assert.equal(moveDealSchema.safeParse({ action: "LOSE", revision: 1, loseLead: false }).success, false);
    assert.equal(moveDealSchema.safeParse({ action: "WIN", revision: 1, status: "WON" }).success, false, "unknown fields are refused");
    assert.equal(dealPartySchema.safeParse({ role: "SELLER", name: " " }).success, false);
    assert.equal(dealPartySchema.parse({ role: "SELLER", name: "Mira Example", email: "" }).email, null);
  });
});
