import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeShortlist, interestRequest, leadPropertiesSchema, needsSaving, shortlistSuggestions, viewingAttendees, viewingsForCard, viewingState, viewingUpdateRequest,
  type LeadViewing, type ViewingForm,
} from "../src/modules/mobile/lead-properties";

const hex = (id: string) => id.replaceAll("-", "");
const lead = "33333333-3333-4333-8333-333333333333";
const [saved, removed, fresh] = ["a", "b", "c"].map(letter => `${letter.repeat(8)}-2222-4222-8222-222222222222`) as [string, string, string];
const [owner, agent] = ["4", "5"].map(digit => `${digit.repeat(8)}-4444-4444-8444-444444444444`) as [string, string];
const viewingId = "66666666-6666-4666-8666-666666666666";
const at = "2026-12-20T06:00:00.123456Z";
const now = new Date("2026-12-28T06:00:00.000Z");
const property = (id: string, extra = {}) => ({
  id: hex(id), propertyReference: "DEMO-P-001", projectId: null, project: { id: "p", projectName: "Marisol Yas Gardens" }, propertyType: "TOWNHOUSE", bedrooms: 3,
  community: "Yas Island", emirate: "Abu Dhabi", inventoryStatus: "AVAILABLE", archivedAt: null, ...extra,
});
const viewing = (extra = {}) => ({
  id: viewingId, propertyId: saved, scheduledAt: "2026-12-27T06:00:00Z", status: "SCHEDULED", viewingNotes: null, customerConfirmation: "PENDING", outcome: null, updatedAt: at,
  property: property(saved), assignedMembershipId: hex(owner), assignedMembership: { id: owner, email: "o@example.test", userProfile: { displayName: "Olivia" } }, followUp: null, ...extra,
});
/** As the web's endpoint answers, with fields the phone does not read. */
const data = (extra = {}) => leadPropertiesSchema.parse({
  organizationId: "11111111-1111-4111-8111-111111111111", page: 1, reviewed: 3,
  shortlist: [
    { id: "x", propertyId: hex(saved), status: "INTERESTED", notes: "Likes the garden", updatedAt: at, createdAt: at, property: property(saved, { assignedMembershipId: agent }) },
    { id: "y", propertyId: removed, status: "REMOVED", notes: "Too far", updatedAt: at, property: property(removed) },
  ],
  viewings: [viewing()], leadAssignedMembershipId: agent,
  viewingAssignees: [{ id: owner, role: "OWNER", name: "Olivia" }, { id: agent, role: "AGENT", name: "Adam" }],
  matches: [saved, removed, fresh].map(id => ({ property: property(id), listing: { askingPriceMinor: "281000000", currency: "AED" }, reasons: [] })),
  ...extra,
});
const parsedViewing = (extra = {}) => data({ viewings: [viewing(extra)] }).viewings[0] as LeadViewing;
const form = (extra: Partial<ViewingForm> = {}): ViewingForm => ({ result: "COMPLETED", confirmation: "CONFIRMED", impression: null, notes: " ", attendeeId: owner, followUp: null, ...extra });
const body = (request: ReturnType<typeof viewingUpdateRequest>) => { assert.ok(request.ok, JSON.stringify(request)); return request.body; };

test("the shortlist leaves out removed properties, and suggestions leave out saved ones", () => {
  assert.deepEqual(activeShortlist(data()).map(item => item.propertyId), [saved]);
  assert.deepEqual(shortlistSuggestions(data()).map(item => item.propertyId), [removed, fresh]);
  assert.deepEqual(shortlistSuggestions(data())[0], { propertyId: removed, title: "3-bed townhouse, Marisol Yas Gardens", detail: "AED 2,810,000 · Yas Island · DEMO-P-001" });
});

test("a change names the exact version it replaces, and keeps the feedback unless new feedback is given", () => {
  assert.deepEqual(interestRequest(data(), lead, saved, "REMOVED"), { ok: true, body: { propertyId: saved, status: "REMOVED", notes: "Likes the garden", expectedUpdatedAt: at } });
  assert.deepEqual(interestRequest(data(), lead, removed, "SAVED"), { ok: true, body: { propertyId: removed, status: "SAVED", notes: "Too far", expectedUpdatedAt: at } });
  assert.deepEqual(interestRequest(data(), lead, saved, "NOT_INTERESTED", "  "), { ok: true, body: { propertyId: saved, status: "NOT_INTERESTED", notes: null, expectedUpdatedAt: at } });
  assert.deepEqual(interestRequest(data(), lead, fresh, "SAVED"), { ok: true, body: { propertyId: fresh, status: "SAVED", notes: null } });
});

test("a viewing needs the property saved or marked interested first", () => {
  assert.deepEqual([saved, removed, fresh].map(id => needsSaving(data(), id)), [false, true, true]);
  const declined = data({ shortlist: [{ propertyId: saved, status: "NOT_INTERESTED", notes: null, updatedAt: at, property: property(saved) }] });
  assert.equal(needsSaving(declined, saved), true);
});

test("results are sent the way the server records them", () => {
  const sent = (extra: Partial<ViewingForm>) => { const { status, outcome } = body(viewingUpdateRequest(lead, parsedViewing(), form(extra))); return [status, outcome]; };
  assert.deepEqual(sent({ result: "COMPLETED" }), ["COMPLETED", null]);
  assert.deepEqual(sent({ result: "COMPLETED", impression: "POSITIVE" }), ["COMPLETED", "POSITIVE"]);
  assert.deepEqual(sent({ result: "NO_SHOW", impression: "POSITIVE" }), ["COMPLETED", "NO_SHOW"]);
  // An impression chosen before the result was changed does not travel with it.
  assert.deepEqual(sent({ result: "CANCELLED", impression: "NEGATIVE" }), ["CANCELLED", null]);
  assert.deepEqual(sent({ result: "PLANNED", impression: "NEGATIVE" }), ["SCHEDULED", null]);
  const full = body(viewingUpdateRequest(lead, parsedViewing(), form()));
  assert.equal(full.expectedUpdatedAt, at);
  assert.equal(full.notes, null);
  assert.ok(!("leadId" in full) && !("viewingId" in full), "identifiers go in the address");
});

test("a follow-up goes with a result, never with a viewing still planned", () => {
  const followUp = { title: "Send the offer", dueAt: new Date(Date.now() + 86_400_000).toISOString() };
  assert.deepEqual(body(viewingUpdateRequest(lead, parsedViewing(), form({ followUp }))).followUp, followUp);
  assert.equal(body(viewingUpdateRequest(lead, parsedViewing(), form({ result: "PLANNED", followUp }))).followUp, null);
  assert.deepEqual(viewingUpdateRequest(lead, parsedViewing(), form({ followUp: { ...followUp, title: " " } })), { ok: false, message: "Enter a follow-up task." });
  assert.equal(viewingUpdateRequest(lead, parsedViewing(), form({ followUp: { ...followUp, dueAt: "2020-01-01T00:00:00Z" } })).ok, false);
  assert.equal(viewingUpdateRequest(lead, parsedViewing(), form({ result: null })).ok, false);
  assert.equal(viewingUpdateRequest(lead, parsedViewing(), form({ attendeeId: null })).ok, false);
});

test("an agent can attend only when they hold both the lead and the property; whoever is set already stays", () => {
  const names = (extra = {}, current = {}) => viewingAttendees(data(extra), parsedViewing(current)).map(member => member.name);
  assert.deepEqual(names(), ["Olivia", "Adam"]);
  assert.deepEqual(names({ leadAssignedMembershipId: null }), ["Olivia"]);
  assert.deepEqual(names({ viewingAssignees: [] }), ["Olivia"]);
  assert.deepEqual(names({ viewingAssignees: [] }, { assignedMembershipId: null, assignedMembership: null }), []);
});

test("viewings without a result come first, then the next ones, then the past ones, each in words", () => {
  const rows = data({ viewings: [
    viewing({ id: "00000000-0000-4000-8000-000000000001", scheduledAt: "2026-12-30T06:00:00Z", customerConfirmation: "CONFIRMED" }),
    viewing({ id: "00000000-0000-4000-8000-000000000002", scheduledAt: "2026-12-01T06:00:00Z", status: "COMPLETED", outcome: "NO_SHOW" }),
    viewing({ id: "00000000-0000-4000-8000-000000000003", scheduledAt: "2026-12-29T06:00:00Z" }),
    viewing({ id: "00000000-0000-4000-8000-000000000004" }),
    viewing({ id: "00000000-0000-4000-8000-000000000005", scheduledAt: "2026-12-10T06:00:00Z", status: "COMPLETED", outcome: "POSITIVE" }),
    viewing({ id: "00000000-0000-4000-8000-000000000006", scheduledAt: "2027-01-10T06:00:00Z", status: "CANCELLED" }),
  ] }).viewings;
  assert.deepEqual(viewingsForCard(rows, now).map(row => [row.id.slice(-1), viewingState(row, now)]), [
    ["4", "Result not recorded"], ["3", "Awaiting confirmation"], ["1", "Customer confirmed"], ["6", "Cancelled"], ["5", "Took place · Positive"], ["2", "Did not attend"],
  ]);
});
