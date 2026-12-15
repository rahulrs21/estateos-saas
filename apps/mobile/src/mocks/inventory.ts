import type { MobileInventoryItem, MobilePropertyDetail } from "@estateos/shared/mobile";

/** Shaped like GET /api/mobile/inventory, so gallery components take the real type. */
export const demoInventoryCounts = { properties: 30, listings: 22 } as const;

export const demoInventoryItems: MobileInventoryItem[] = [
  {
    id: "demo-p-023", kind: "property", propertyId: "demo-p-023", reference: "DEMO-P-023", name: "Marisol Yas Gardens",
    price: "AED 2,810,000", rentalPeriod: null, propertyType: "TOWNHOUSE", marketType: "OFF_PLAN", purpose: null,
    bedrooms: 3, bathrooms: 4, area: 2350, areaUnit: "SQFT", place: "Yas Island", status: "AVAILABLE", coverMediaId: null,
  },
  {
    id: "demo-p-017", kind: "property", propertyId: "demo-p-017", reference: "DEMO-P-017", name: "Qasr Marjan Shores",
    price: "AED 2,035,000", rentalPeriod: null, propertyType: "APARTMENT", marketType: "OFF_PLAN", purpose: null,
    bedrooms: 2, bathrooms: 2, area: null, areaUnit: "SQFT", place: null, status: "AVAILABLE", coverMediaId: null,
  },
  {
    id: "demo-p-009", kind: "property", propertyId: "demo-p-009", reference: "DEMO-P-009", name: "Qasr Majaz Lakeside",
    price: "AED 1,335,000", rentalPeriod: null, propertyType: "APARTMENT", marketType: "SECONDARY", purpose: null,
    bedrooms: 2, bathrooms: 2, area: null, areaUnit: "SQFT", place: null, status: "RESERVED", coverMediaId: null,
  },
];

/** Shaped like GET /api/mobile/inventory/properties/[id]. */
export const demoPropertyDetail: MobilePropertyDetail = {
  companyId: "demo",
  property: {
    id: "demo-p-023", reference: "DEMO-P-023", title: "3-bed townhouse, Marisol Yas Gardens", price: "AED 2,810,000",
    pricePerArea: "1,196", currency: "AED", propertyType: "TOWNHOUSE", marketType: "OFF_PLAN", status: "AVAILABLE", purpose: "SALE",
    bedrooms: 3, bathrooms: 4, area: 2350, areaUnit: "SQFT", unitNumber: "C1-33", place: "Yas Island, Abu Dhabi",
    project: { id: "demo-project", name: "Marisol Yas Gardens" }, developer: { id: "demo-developer", name: "Marisol Bay Developers" },
    building: null, agent: null, photoIds: [],
  },
  listings: [],
  location: { precision: "EXACT", latitude: 24.4888, longitude: 54.6042, radiusMeters: null },
};

/** Not served yet (needs a property-side SQL Connect read); shown in the gallery only. */
export const demoInterestedLead = { initials: "HA", name: "Huda Al Kaabi", detail: "On shortlist · in budget" } as const;
