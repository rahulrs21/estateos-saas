import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatMinorPrice, mobileInventoryListSchema, mobileInventoryMapQuerySchema, mobileInventoryMapSchema, mobileInventoryQuerySchema, mobilePropertyDetailSchema, pricePerArea,
  propertyTitle, toMobileInventoryList, toMobileInventoryMap, toMobilePropertyDetail, type InventoryListingRow, type InventoryPropertyDetail, type InventoryPropertyRow,
} from "../src/modules/mobile/inventory";

const company = "11111111-1111-4111-8111-111111111111";
const propertyId = "22222222-2222-4222-8222-222222222222";
const listingId = "33333333-3333-4333-8333-333333333333";

const propertyRow: InventoryPropertyRow = {
  id: propertyId, propertyReference: "DEMO-P-023", propertyType: "TOWNHOUSE", marketType: "OFF_PLAN", inventoryStatus: "AVAILABLE",
  bedrooms: 3, bathrooms: 4, builtUpArea: 2350, areaUnit: "SQFT", emirate: "ABU_DHABI", city: "Abu Dhabi", community: "Yas Island",
  referencePriceMinor: "281000000", unitNumber: "C1-33", project: { projectName: "Marisol Yas Gardens" }, building: null,
  inventoryMedias_on_property: [
    { id: "floor-plan", contentType: "image/png", mediaKind: "FLOOR_PLAN" },
    { id: "cover-photo", contentType: "image/jpeg", mediaKind: "PROPERTY_PHOTO" },
  ],
};

const listingRow: InventoryListingRow = {
  id: listingId, propertyId, listingReference: "DEMO-L-007", listingPurpose: "RENT", marketType: "SECONDARY", title: "Lakeside 2 bed",
  askingPriceMinor: "13350050", currency: "AED", rentalPeriod: "YEARLY", listingStatus: "ACTIVE",
  property: {
    propertyReference: "DEMO-P-031", propertyType: "APARTMENT", bedrooms: 2, bathrooms: 2, builtUpArea: 1100, areaUnit: "SQFT",
    emirate: "DUBAI", city: null, community: null, project: { projectName: "Qasr Majaz Lakeside" }, building: null,
    inventoryMedias_on_property: [{ id: "listing-cover" }],
  },
};

test("GET /api/mobile/inventory query: defaults, strict parameters and the inventory search limit", () => {
  assert.deepEqual(mobileInventoryQuerySchema.parse({}), { view: "properties", page: 1 });
  assert.deepEqual(mobileInventoryQuerySchema.parse({ view: "listings", page: "3", propertyStatus: "AVAILABLE", listingStatus: "ACTIVE" }),
    { view: "listings", page: 3, propertyStatus: "AVAILABLE", listingStatus: "ACTIVE" });
  assert.equal(mobileInventoryQuerySchema.safeParse({ organizationId: company }).success, false, "a client-supplied organization is refused");
  assert.equal(mobileInventoryQuerySchema.safeParse({ propertyStatus: "ACTIVE" }).success, false, "listing statuses do not filter properties");
  assert.equal(mobileInventoryQuerySchema.safeParse({ view: "projects" }).success, false);
  assert.equal(mobileInventoryQuerySchema.safeParse({ page: "0" }).success, false);
  assert.equal(mobileInventoryQuerySchema.safeParse({ search: "x".repeat(121) }).success, false);
});

test("GET /api/mobile/inventory carries the properties page, both counts, and matches the app's schema", () => {
  const view = toMobileInventoryList({
    companyId: company, view: "properties", page: 1,
    properties: { rows: [propertyRow], total: 30, hasNext: true },
    listings: { rows: [], total: 22, hasNext: false },
  });
  assert.deepEqual(mobileInventoryListSchema.parse(view), view);
  assert.deepEqual(view.counts, { properties: 30, listings: 22 });
  assert.equal(view.total, 30);
  assert.deepEqual(view.items[0], {
    id: propertyId, kind: "property", propertyId, reference: "DEMO-P-023", name: "Marisol Yas Gardens", price: "AED 2,810,000",
    rentalPeriod: null, propertyType: "TOWNHOUSE", marketType: "OFF_PLAN", purpose: null, bedrooms: 3, bathrooms: 4, area: 2350,
    areaUnit: "SQFT", place: "Yas Island", status: "AVAILABLE", coverMediaId: "cover-photo",
  }, "a floor plan is never the cover photo");
});

test("GET /api/mobile/inventory listings: the row opens its property", () => {
  const view = toMobileInventoryList({
    companyId: company, view: "listings", page: 2,
    properties: { rows: [], total: 30, hasNext: false },
    listings: { rows: [listingRow], total: 22, hasNext: false },
  });
  assert.deepEqual(mobileInventoryListSchema.parse(view), view);
  const [item] = view.items;
  assert.equal(item?.kind, "listing");
  assert.equal(item?.propertyId, propertyId);
  assert.equal(item?.price, "AED 133,500.50");
  assert.equal(item?.place, "Dubai", "falls back to the emirate's name");
  assert.equal(item?.coverMediaId, "listing-cover");
  assert.equal(view.total, 22);
});

const detail = (display: InventoryPropertyDetail["location"]["display"]): InventoryPropertyDetail => ({
  company: { id: company },
  property: {
    ...propertyRow,
    project: { id: "p1", projectName: "Marisol Yas Gardens", developer: { id: "d1", name: "Marisol Bay Developers" } },
    assignedMembership: null,
    // Stored order puts the cover second; the phone gets it first.
    inventoryMedias_on_property: [
      { id: "photo-2", contentType: "image/jpeg", mediaKind: "PROPERTY_PHOTO", isCover: false },
      { id: "photo-1", contentType: "image/jpeg", mediaKind: "PROPERTY_PHOTO", isCover: true },
      { id: "brochure", contentType: "application/pdf", mediaKind: "BROCHURE", isCover: false },
    ],
    internalNotes: "owner will accept 2.6M",
  } as InventoryPropertyDetail["property"],
  listings: [{ ...listingRow, listingPurpose: "SALE", listingStatus: "ACTIVE", rentalPeriod: null, askingPriceMinor: "281000000" }],
  location: { display },
});

test("GET /api/mobile/inventory/properties/[id] describes the property as Property detail shows it", () => {
  const view = toMobilePropertyDetail(detail({ mode: "EXACT", precision: "EXACT", latitude: 24.49, longitude: 54.6, radiusMeters: null, placeId: "ChIJ-secret-place" }));
  assert.deepEqual(mobilePropertyDetailSchema.parse(view), view);
  assert.equal(view.property.title, "3-bed townhouse, Marisol Yas Gardens");
  assert.equal(view.property.price, "AED 2,810,000");
  assert.equal(view.property.pricePerArea, "1,196");
  assert.equal(view.property.place, "Yas Island, Abu Dhabi");
  assert.equal(view.property.purpose, "SALE");
  assert.equal(view.property.agent, null);
  assert.deepEqual(view.property.developer, { id: "d1", name: "Marisol Bay Developers" });
  assert.deepEqual(view.property.photoIds, ["photo-1", "photo-2"], "photos only, cover first");
  assert.deepEqual(view.location, { precision: "EXACT", latitude: 24.49, longitude: 54.6, radiusMeters: null });
  assert.ok(!JSON.stringify(view).includes("owner will accept"), "internal notes stay on the server");
  assert.ok(!JSON.stringify(view).includes("ChIJ-secret-place"), "the place ID stays on the server");
});

test("Property detail keeps the web's location rules: hidden stays hidden, approximate is an area", () => {
  assert.equal(toMobilePropertyDetail(detail({ mode: "HIDDEN", precision: "NONE", latitude: null, longitude: null, radiusMeters: null, placeId: null })).location, null);
  assert.deepEqual(toMobilePropertyDetail(detail({ mode: "APPROXIMATE", precision: "APPROXIMATE", latitude: 24.5, longitude: 54.6, radiusMeters: 1000, placeId: null })).location,
    { precision: "APPROXIMATE", latitude: 24.5, longitude: 54.6, radiusMeters: 1000 });
});

test("prices and titles", () => {
  assert.equal(formatMinorPrice("0"), "AED 0");
  assert.equal(formatMinorPrice("100"), "AED 1");
  assert.equal(formatMinorPrice(null), null);
  assert.equal(formatMinorPrice("-5"), null);
  assert.equal(formatMinorPrice("12.5"), null);
  assert.equal(pricePerArea("281000000", 0), null);
  assert.equal(pricePerArea(null, 2350), null);
  assert.equal(propertyTitle({ propertyType: "APARTMENT", bedrooms: 0, name: null }), "Studio apartment");
  assert.equal(propertyTitle({ propertyType: "OFFICE", bedrooms: null, name: "Bay Square" }), "Office, Bay Square");
});

test("GET /api/mobile/inventory/map query: the list's filters, and all four edges or none", () => {
  assert.deepEqual(mobileInventoryMapQuerySchema.parse({ view: "listings", listingStatus: "ACTIVE" }), { view: "listings", listingStatus: "ACTIVE" });
  assert.equal(mobileInventoryMapQuerySchema.parse({ south: "24.1", north: "25.4", west: "54.2", east: "55.6" }).north, 25.4);
  assert.equal(mobileInventoryMapQuerySchema.safeParse({ south: "24.1", north: "25.4" }).success, false);
  assert.equal(mobileInventoryMapQuerySchema.safeParse({ south: "24", north: "95", west: "54", east: "55" }).success, false);
  assert.equal(mobileInventoryMapQuerySchema.safeParse({ organizationId: company }).success, false, "a client-supplied organization is refused");
});

test("GET /api/mobile/inventory/map keeps hidden locations and stored points out", () => {
  const place = { mode: "APPROXIMATE" as const, precision: "APPROXIMATE" as const, latitude: 24.495, longitude: 54.605, radiusMeters: 800, placeId: null };
  const view = toMobileInventoryMap({
    companyId: company, view: "properties", total: 30, mappedAll: 27, hasMore: false,
    pins: [
      { ...propertyRow, coverMediaId: "cover-photo", location: place },
      { ...propertyRow, id: "hidden", coverMediaId: null, location: { mode: "HIDDEN", precision: "NONE", latitude: null, longitude: null, radiusMeters: null, placeId: null } },
    ],
  });
  assert.deepEqual(mobileInventoryMapSchema.parse(view), view);
  assert.equal(view.pins.length, 1);
  assert.equal(view.pins[0].item.coverMediaId, "cover-photo");
  assert.deepEqual(view.pins[0].location, { precision: "APPROXIMATE", latitude: 24.495, longitude: 54.605, radiusMeters: 800 });
  assert.deepEqual([view.total, view.mapped], [30, 27]);
});

test("GET /api/mobile/inventory/map listings open their property", () => {
  const view = toMobileInventoryMap({
    companyId: company, view: "listings", total: 1, mappedAll: 1, hasMore: false,
    pins: [{ ...listingRow, property: { id: propertyId, propertyReference: "DEMO-P-031", propertyType: "APARTMENT", bedrooms: 2, emirate: "DUBAI", project: { projectName: "Qasr Majaz Lakeside" }, coverMediaId: "listing-cover" },
      location: { mode: "EXACT", precision: "EXACT", latitude: 25.2, longitude: 55.3, radiusMeters: null, placeId: "secret-place" } }],
  });
  assert.deepEqual(mobileInventoryMapSchema.parse(view), view);
  assert.equal(view.pins[0].item.propertyId, propertyId);
  assert.equal(view.pins[0].item.kind, "listing");
  assert.equal(view.pins[0].item.coverMediaId, "listing-cover");
  assert.equal("placeId" in view.pins[0].location, false);
});
