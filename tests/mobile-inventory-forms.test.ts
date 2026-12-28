import assert from "node:assert/strict";
import { test } from "node:test";
import { listingInputSchema, listingStatusInputSchema, propertyInputSchema } from "../src/modules/inventory/validation";
import {
  canAddListing, canEditListing, canManageInventory, initialListingValues, initialPropertyValues, inventoryOptionsSchema, inventoryStatusChoices, listingBody, listingRecordBody, listingRecordSchema,
  listingStepLabel, listingSteps, listingStepWarning, majorFromMinor, mergeChanges, minorFromMajor, newListingBody, propertyBody, propertyRecordBody, propertyRecordSchema, toInventoryOptions,
  type ListingFormValues, type PropertyFormValues,
} from "../src/modules/mobile/inventory-forms";

const uuid = (digit: string) => `${digit.repeat(8)}-${digit.repeat(4)}-4${digit.repeat(3)}-8${digit.repeat(3)}-${digit.repeat(12)}`;
const hex = (id: string) => id.replaceAll("-", "");
const [org, propertyId, projectId, buildingId, agentId, listingId] = ["1", "2", "3", "4", "5", "6"].map(uuid) as [string, string, string, string, string, string];

/** As the web's endpoint answers: IDs without dashes, fields the phone does not read. */
const property = (extra = {}) => propertyRecordSchema.parse({
  id: hex(propertyId), organizationId: hex(org), propertyReference: "DEMO-P-030", projectId: hex(projectId), project: { id: hex(projectId), projectName: "Marisol" },
  buildingId: hex(buildingId), building: { name: "Tower A" }, unitNumber: "1204", propertyType: "APARTMENT", marketType: "SECONDARY", bedrooms: 2, bathrooms: 2.5, floorNumber: 12,
  builtUpArea: 1250.5, plotArea: null, areaUnit: "SQFT", furnishedStatus: null, parkingSpaces: 1, view: "Sea", emirate: "DUBAI", city: null, community: "Dubai Marina", area: null, address: null,
  latitude: 25.08, longitude: 55.14, googlePlaceId: null, mapDisplayMode: "APPROXIMATE", referencePriceMinor: "203500000", internalNotes: null, ownershipReference: null, mandateReference: null,
  assignedMembershipId: hex(agentId), assignedMembership: { email: "agent@example.test", userProfile: { displayName: "Amir" } }, occupancyStatus: "VACANT", inventoryStatus: "AVAILABLE",
  createdAt: "2026-12-01T00:00:00Z", propertyAmenities_on_property: [], ...extra,
});
const listing = (extra = {}) => listingRecordSchema.parse({
  id: hex(listingId), organizationId: hex(org), propertyId: hex(propertyId), listingReference: "DEMO-L-030", listingPurpose: "RENT", marketType: "SECONDARY", title: "2-bed in Marina", description: null,
  askingPriceMinor: "12000050", currency: "USD", rentalPeriod: "YEARLY", assignedMembershipId: null, assignedMembership: null, listingStatus: "ACTIVE", publicationStatus: "NOT_PUBLISHED",
  advertisingPermitNumber: null, permitExpiryDate: "2027-03-31", permitVerificationUrl: null, property: {}, ...extra,
});
const body = (form: { ok: boolean; body?: Record<string, unknown> }) => { assert.ok(form.ok, JSON.stringify(form)); return form.body!; };
const propertyValues = (extra: Partial<PropertyFormValues> = {}): PropertyFormValues => ({ ...initialPropertyValues(null), reference: "P-1", ...extra });
const listingValues = (extra: Partial<ListingFormValues> = {}): ListingFormValues => ({ ...initialListingValues(null, null), reference: "L-1", title: "Sea view", price: "100", ...extra });

test("prices go from dirhams to fils and back without losing any", () => {
  for (const [typed, minor] of [["2,810,000", "281000000"], ["2810000.5", "281000050"], ["0", "0"], ["0.05", "5"], ["9999999999999999.99", "999999999999999999"]] as const) assert.equal(minorFromMajor(typed), minor);
  assert.equal(minorFromMajor("  "), null);
  for (const wrong of ["-1", "1.234", "abc", "1e6", "12345678901234567"]) assert.equal(minorFromMajor(wrong), undefined);
  for (const [minor, typed] of [["281000000", "2810000"], ["281000050", "2810000.50"], ["5", "0.05"], ["0", "0"], [null, ""]] as const) {
    assert.equal(majorFromMinor(minor), typed);
    assert.equal(minorFromMajor(typed), minor);
  }
});

test("what the property form accepts, the server accepts", () => {
  propertyInputSchema.parse(body(propertyBody(propertyValues())));
  const full = property();
  const sent = propertyInputSchema.parse(propertyRecordBody(full));
  assert.equal(sent.latitude, 25.08, "the map pin travels with every edit");
  assert.equal(sent.bathrooms, 2.5);
  assert.equal(sent.builtUpArea, 1250.5);
  assert.equal(sent.assignedMembershipId, agentId, "IDs are sent with dashes");
  const edges = body(propertyBody(propertyValues({ bedrooms: "100", bathrooms: "0", floorNumber: "300", parkingSpaces: "1,000", builtUpArea: "100,000,000", plotArea: "0.5", view: "x".repeat(120), address: "x".repeat(1000), internalNotes: "x".repeat(4000) })));
  propertyInputSchema.parse(edges);
});

test("what the server refuses, the property form points at first", () => {
  const cases: [Partial<PropertyFormValues>, string, unknown][] = [
    [{ reference: " " }, "propertyReference", ""], [{ reference: "x".repeat(81) }, "propertyReference", "x".repeat(81)], [{ unitNumber: "x".repeat(81) }, "unitNumber", "x".repeat(81)],
    [{ bedrooms: "101" }, "bedrooms", 101], [{ bedrooms: "1.5" }, "bedrooms", 1.5], [{ bathrooms: "101" }, "bathrooms", 101], [{ floorNumber: "301" }, "floorNumber", 301],
    [{ builtUpArea: "0" }, "builtUpArea", 0], [{ plotArea: "100000001" }, "plotArea", 100000001], [{ parkingSpaces: "1001" }, "parkingSpaces", 1001], [{ view: "x".repeat(121) }, "view", "x".repeat(121)],
    [{ city: "x".repeat(121) }, "city", "x".repeat(121)], [{ community: "x".repeat(161) }, "community", "x".repeat(161)], [{ area: "x".repeat(161) }, "area", "x".repeat(161)],
    [{ address: "x".repeat(1001) }, "address", "x".repeat(1001)], [{ internalNotes: "x".repeat(4001) }, "internalNotes", "x".repeat(4001)], [{ price: "1.234" }, "referencePriceMinor", "1.234"],
    [{ ownershipReference: "x".repeat(161) }, "ownershipReference", "x".repeat(161)], [{ mandateReference: "x".repeat(161) }, "mandateReference", "x".repeat(161)],
  ];
  const good = body(propertyBody(propertyValues()));
  for (const [change, field, value] of cases) {
    const result = propertyBody(propertyValues(change));
    assert.ok(!result.ok, `${field} should be refused`);
    assert.deepEqual(Object.keys(result.fieldErrors), Object.keys(change));
    assert.equal(propertyInputSchema.safeParse({ ...good, [field]: value }).success, false, `the server refuses ${field} too`);
  }
  assert.equal(propertyBody(propertyValues({ bedrooms: "two" })).ok, false);
});

test("a building never goes without its project", () => {
  const values = initialPropertyValues(property());
  const sent = body(propertyBody({ ...values, project: null }));
  assert.equal(sent.projectId, null);
  assert.equal(sent.buildingId, null);
});

test("the listing form matches the server: rent has a period, sale has none", () => {
  const sale = newListingBody(body(listingBody(listingValues())), hex(propertyId));
  assert.deepEqual([sale.rentalPeriod, sale.listingStatus, sale.currency, sale.propertyId], [null, "DRAFT", "AED", propertyId]);
  listingInputSchema.parse(sale);
  listingInputSchema.parse(newListingBody(body(listingBody(listingValues({ purpose: "RENT", rentalPeriod: "MONTHLY", permitExpiry: "2027-02-28", permitUrl: "https://dld.example/1" }))), propertyId));
  const cases: [Partial<ListingFormValues>, string, unknown][] = [
    [{ title: "x" }, "title", "x"], [{ title: "x".repeat(181) }, "title", "x".repeat(181)], [{ reference: "" }, "listingReference", ""], [{ price: "" }, "askingPriceMinor", null],
    [{ description: "x".repeat(4001) }, "description", "x".repeat(4001)], [{ permitNumber: "x".repeat(121) }, "advertisingPermitNumber", "x".repeat(121)],
    [{ permitExpiry: "2027-02-30" }, "permitExpiryDate", "2027-02-30"], [{ permitExpiry: "31/03/2027" }, "permitExpiryDate", "31/03/2027"],
    [{ permitUrl: "dld.example/1" }, "permitVerificationUrl", "dld.example/1"], [{ permitUrl: "javascript:alert(1)" }, "permitVerificationUrl", "javascript:alert(1)"],
  ];
  for (const [change, field, value] of cases) {
    const result = listingBody(listingValues(change));
    assert.ok(!result.ok, `${field} should be refused`);
    assert.deepEqual(Object.keys(result.fieldErrors), Object.keys(change));
    assert.equal(listingInputSchema.safeParse({ ...sale, [field]: value }).success, false, `the server refuses ${field} too`);
  }
});

test("a new listing starts from its property; an edit keeps the currency, property and status", () => {
  const started = initialListingValues(null, { title: "2-bed apartment, Marisol", marketType: "OFF_PLAN", price: "203500000", agent: { id: agentId, name: "Amir" } });
  assert.deepEqual([started.title, started.price, started.marketType, started.agent?.name], ["2-bed apartment, Marisol", "2035000", "OFF_PLAN", "Amir"]);
  const stored = listingInputSchema.parse(listingRecordBody(listing()));
  assert.deepEqual([stored.currency, stored.listingStatus, stored.propertyId, stored.askingPriceMinor, stored.rentalPeriod], ["USD", "ACTIVE", propertyId, "12000050", "YEARLY"]);
});

test("saving changes only what the member changed, on the record as it is now", () => {
  const opened = propertyRecordBody(property())!;
  const next = body(propertyBody({ ...initialPropertyValues(property()), price: "2,100,000" }));
  // Meanwhile someone moved the pin and wrote a note on the web.
  const latest = propertyRecordBody(property({ latitude: 25.1, internalNotes: "Keys at reception" }))!;
  const merged = mergeChanges(opened, latest, next);
  assert.ok(merged.ok && merged.changed);
  assert.deepEqual([merged.body.referencePriceMinor, merged.body.latitude, merged.body.internalNotes], ["210000000", 25.1, "Keys at reception"]);
  propertyInputSchema.parse(merged.body);
});

test("nothing changed sends nothing, and a clash is told instead of overwritten", () => {
  const opened = propertyRecordBody(property())!;
  const same = mergeChanges(opened, opened, body(propertyBody(initialPropertyValues(property()))));
  assert.ok(same.ok && !same.changed);
  const next = body(propertyBody({ ...initialPropertyValues(property()), price: "2,100,000" }));
  const clash = mergeChanges(opened, propertyRecordBody(property({ referencePriceMinor: "199900000" }))!, next);
  assert.ok(!clash.ok && clash.message.includes("the price"));
  const agreed = mergeChanges(opened, propertyRecordBody(property({ referencePriceMinor: "210000000" }))!, next);
  assert.ok(agreed.ok, "both chose the same price");
});

test("purpose and rental period change together", () => {
  const opened = listingRecordBody(listing())!;
  const next = body(listingBody({ ...initialListingValues(listing(), null), purpose: "SALE" }));
  const merged = mergeChanges(opened, listingRecordBody(listing({ rentalPeriod: "YEARLY", description: "New words" }))!, next);
  assert.ok(merged.ok);
  assert.deepEqual([merged.body.listingPurpose, merged.body.rentalPeriod, merged.body.description], ["SALE", null, "New words"]);
  listingInputSchema.parse(merged.body);
});

test("who may do what follows the server's rules", () => {
  assert.deepEqual(["OWNER", "ADMIN", "MANAGER", "AGENT"].map(canManageInventory), [true, true, false, false]);
  assert.deepEqual(["OWNER", "ADMIN", "MANAGER", "AGENT"].map(canAddListing), [true, true, false, true]);
  assert.ok(canEditListing("ADMIN", "ACTIVE") && canEditListing("AGENT", "DRAFT") && !canEditListing("AGENT", "ACTIVE") && !canEditListing("MANAGER", "DRAFT"));
  assert.deepEqual(listingSteps("AGENT", "DRAFT"), ["PENDING_REVIEW"]);
  assert.deepEqual(listingSteps("AGENT", "APPROVED"), []);
  assert.deepEqual(listingSteps("MANAGER", "DRAFT"), []);
  for (const status of ["DRAFT", "PENDING_REVIEW", "APPROVED", "ACTIVE", "PAUSED", "CLOSED", "SOLD", "WITHDRAWN"]) {
    for (const next of listingSteps("OWNER", status)) listingStatusInputSchema.parse({ expectedStatus: status, status: next });
  }
  assert.deepEqual([listingStepLabel("PAUSED", "ACTIVE"), listingStepLabel("APPROVED", "ACTIVE")], ["Resume", "Activate"]);
  assert.ok(listingStepWarning("ARCHIVED") && listingStepWarning("CLOSED") && !listingStepWarning("PAUSED"));
  assert.deepEqual(inventoryStatusChoices("SOLD").map(option => option.value), ["SOLD", "INACTIVE"]);
  assert.equal(inventoryStatusChoices(null).length, 6);
});

test("the options answer names agents and writes IDs with dashes", () => {
  const answer = toInventoryOptions({ companyId: hex(org), role: "OWNER", membershipId: hex(agentId), agents: [
    { id: hex(agentId), email: "amir@example.test", userProfile: { displayName: "Amir" } }, { id: hex(listingId), email: "new@example.test", userProfile: null },
  ] });
  assert.deepEqual(inventoryOptionsSchema.parse(answer), answer);
  assert.deepEqual(answer.agents, [{ id: agentId, name: "Amir" }, { id: listingId, name: "new@example.test" }]);
  assert.equal(answer.membershipId, agentId);
});
