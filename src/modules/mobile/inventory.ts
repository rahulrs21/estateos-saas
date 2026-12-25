import { z } from "zod";

import { emirateLabels, type DisplayLocation } from "../maps/geo";
import { canonicalUuid } from "../organizations/server/identifiers";

/**
 * The inventory shapes the mobile app reads (GET /api/mobile/inventory and
 * /api/mobile/inventory/properties/[id]). The server builds them from the web's own inventory
 * reads, which keep their tenant and role checks; the app parses them with these schemas.
 * Raw coordinates never leave the server: the property location is the web's mode-aware display
 * location (exact only for owners and admins, or when the property is set to show it exactly).
 */

const id = z.string().min(1);
const text = z.string().nullable();
const count = z.number().int().nonnegative();
const amount = z.number().nonnegative().nullable();

export const MOBILE_INVENTORY_VIEWS = ["properties", "listings"] as const;
export const INVENTORY_STATUSES = ["DRAFT", "AVAILABLE", "RESERVED", "SOLD", "RENTED", "INACTIVE"] as const;
export const LISTING_STATUSES = ["DRAFT", "PENDING_REVIEW", "APPROVED", "ACTIVE", "PAUSED", "CLOSED", "ARCHIVED", "UNDER_OFFER", "SOLD", "RENTED", "WITHDRAWN", "EXPIRED"] as const;
export const PROPERTY_TYPES = ["APARTMENT", "VILLA", "TOWNHOUSE", "PENTHOUSE", "PLOT", "COMMERCIAL", "OFFICE", "RETAIL", "WAREHOUSE"] as const;
export const MARKET_TYPES = ["OFF_PLAN", "SECONDARY"] as const;
export const LISTING_PURPOSES = ["SALE", "RENT"] as const;
export const AREA_UNITS = ["SQFT", "SQM"] as const;
export const RENTAL_PERIODS = ["MONTHLY", "YEARLY"] as const;

/** The longest search the inventory queries accept (their `search.size() <= 122` rule, less the two wildcards). */
export const INVENTORY_SEARCH_MAX = 120;
export const INVENTORY_PAGE_SIZE = 25;

/** Query parameters of GET /api/mobile/inventory. Unknown parameters are refused. */
export const mobileInventoryQuerySchema = z.strictObject({
  view: z.enum(MOBILE_INVENTORY_VIEWS).default("properties"),
  search: z.string().trim().max(INVENTORY_SEARCH_MAX).optional(),
  /** Filters the Properties segment and its count. */
  propertyStatus: z.enum(INVENTORY_STATUSES).optional(),
  /** Filters the Listings segment and its count. */
  listingStatus: z.enum(LISTING_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(401).default(1),
});
export type MobileInventoryQuery = z.infer<typeof mobileInventoryQuerySchema>;

const itemSchema = z.object({
  /** The property ID for a property row, the listing ID for a listing row. */
  id,
  kind: z.enum(["property", "listing"]),
  /** Property detail opens with this, from either kind of row. */
  propertyId: id,
  reference: z.string(),
  /** Project, else building, else the listing title or reference ("Marisol Yas Gardens"). */
  name: z.string(),
  /** Formatted ("AED 2,810,000"), or null when no price is set. */
  price: text,
  rentalPeriod: z.enum(RENTAL_PERIODS).nullable(),
  propertyType: z.enum(PROPERTY_TYPES),
  marketType: z.enum(MARKET_TYPES),
  purpose: z.enum(LISTING_PURPOSES).nullable(),
  bedrooms: amount,
  bathrooms: amount,
  area: amount,
  areaUnit: z.enum(AREA_UNITS),
  /** The most specific place name ("Yas Island"). */
  place: text,
  /** An inventory status for properties, a listing status for listings. */
  status: z.string(),
  /** An inventory media ID: GET /api/inventory/media/[id]/content returns the photo. */
  coverMediaId: text,
});
export type MobileInventoryItem = z.infer<typeof itemSchema>;

/** GET /api/mobile/inventory: one page of one segment, with both segments' counts. */
export const mobileInventoryListSchema = z.object({
  companyId: id,
  view: z.enum(MOBILE_INVENTORY_VIEWS),
  items: z.array(itemSchema),
  total: count,
  page: z.number().int().positive(),
  hasNext: z.boolean(),
  counts: z.object({ properties: count, listings: count }),
});
export type MobileInventoryList = z.infer<typeof mobileInventoryListSchema>;

const locationSchema = z.object({
  precision: z.enum(["EXACT", "APPROXIMATE"]),
  latitude: z.number(),
  longitude: z.number(),
  /** Set for approximate locations: draw an area this wide, not a pin. */
  radiusMeters: z.number().nullable(),
});

/**
 * Query parameters of GET /api/mobile/inventory/map: the list's filters, and the area on screen
 * when there are more pins than one answer carries (all four edges, or none).
 */
export const mobileInventoryMapQuerySchema = mobileInventoryQuerySchema.omit({ page: true }).extend({
  south: z.coerce.number().min(-90).max(90).optional(),
  north: z.coerce.number().min(-90).max(90).optional(),
  west: z.coerce.number().min(-180).max(180).optional(),
  east: z.coerce.number().min(-180).max(180).optional(),
}).refine(query => [query.south, query.north, query.west, query.east].filter(edge => edge !== undefined).length % 4 === 0,
  { message: "Send all four map bounds or none.", path: ["south"] });

/** GET /api/mobile/inventory/map: the pins of one segment, each with the row its card shows. */
export const mobileInventoryMapSchema = z.object({
  companyId: id,
  view: z.enum(MOBILE_INVENTORY_VIEWS),
  pins: z.array(z.object({ item: itemSchema, location: locationSchema })),
  /** Every match, on the map or not. */
  total: count,
  /** Matches with a location that may be shown, anywhere. */
  mapped: count,
  /** There are more in this area than `pins`: zoom in, or narrow the filters. */
  hasMore: z.boolean(),
});
export type MobileInventoryMap = z.infer<typeof mobileInventoryMapSchema>;

/** GET /api/mobile/inventory/properties/[id]: everything Property detail shows. */
export const mobilePropertyDetailSchema = z.object({
  companyId: id,
  property: z.object({
    id,
    reference: z.string(),
    /** "3-bed townhouse, Marisol Yas Gardens". */
    title: z.string(),
    price: text,
    /** Price per area unit, whole dirhams ("1,196"), when price and area are both set. */
    pricePerArea: text,
    currency: z.string(),
    propertyType: z.enum(PROPERTY_TYPES),
    marketType: z.enum(MARKET_TYPES),
    status: z.enum(INVENTORY_STATUSES),
    /** The purpose of its live listing, when it has one ("FOR SALE" on the status line). */
    purpose: z.enum(LISTING_PURPOSES).nullable(),
    bedrooms: amount,
    bathrooms: amount,
    area: amount,
    areaUnit: z.enum(AREA_UNITS),
    unitNumber: text,
    /** "Yas Island, Abu Dhabi". */
    place: text,
    project: z.object({ id, name: z.string() }).nullable(),
    developer: z.object({ id, name: z.string() }).nullable(),
    building: text,
    agent: text,
    /** Photos only, cover first. */
    photoIds: z.array(id),
  }),
  listings: z.array(z.object({
    id,
    reference: z.string(),
    title: z.string(),
    purpose: z.enum(LISTING_PURPOSES),
    price: text,
    rentalPeriod: z.enum(RENTAL_PERIODS).nullable(),
    status: z.enum(LISTING_STATUSES),
  })),
  /** Null when the property's location is hidden or not set. */
  location: locationSchema.nullable(),
});
export type MobilePropertyDetail = z.infer<typeof mobilePropertyDetailSchema>;

/* ---------- Building the shapes (server side; pure, so tests run them without a database) ---------- */

type Named = { email: string; userProfile?: { displayName: string } | null } | null | undefined;
type Media = { id: string; contentType?: string; mediaKind?: string; isCover?: boolean };

/** The fields the web's ListPropertiesAdvanced returns that a phone row needs. */
export type InventoryPropertyRow = {
  id: string; propertyReference: string; propertyType: string; marketType: string; inventoryStatus: string;
  bedrooms?: number | null; bathrooms?: number | null; builtUpArea?: number | null; areaUnit: string;
  emirate?: string | null; city?: string | null; community?: string | null; area?: string | null;
  referencePriceMinor?: string | null; unitNumber?: string | null;
  project?: { projectName: string } | null; building?: { name: string } | null;
  inventoryMedias_on_property: readonly Media[];
};

/** The fields the web's ListPropertyListings returns that a phone row needs. */
export type InventoryListingRow = {
  id: string; propertyId: string; listingReference: string; listingPurpose: string; marketType: string; title: string;
  askingPriceMinor: string; currency: string; rentalPeriod?: string | null; listingStatus: string;
  property: {
    propertyReference: string; propertyType: string; bedrooms?: number | null; bathrooms?: number | null;
    builtUpArea?: number | null; areaUnit: string; emirate?: string | null; city?: string | null; community?: string | null;
    project?: { projectName: string } | null; building?: { name: string } | null;
    inventoryMedias_on_property: readonly { id: string }[];
  };
};

/** The fields the web's getPropertyDetailData returns (raw coordinates already removed). */
export type InventoryPropertyDetail = {
  company: { id: string };
  property: InventoryPropertyRow & {
    project?: { id: string; projectName: string; developer: { id: string; name: string } } | null;
    building?: { id?: string; name: string } | null;
    assignedMembership?: Named;
    inventoryMedias_on_property: readonly Media[];
  };
  listings: readonly (Omit<InventoryListingRow, "property"> & { property?: unknown })[];
  location: { display: DisplayLocation };
};

const clean = (value: string | null | undefined) => value?.trim() || null;
const memberName = (member: Named) => (member ? member.userProfile?.displayName?.trim() || member.email : null);
const pick = <T extends readonly string[]>(values: T, value: string | null | undefined, fallback: T[number]): T[number] =>
  values.includes(value as T[number]) ? (value as T[number]) : fallback;
const optionalPick = <T extends readonly string[]>(values: T, value: string | null | undefined): T[number] | null =>
  values.includes(value as T[number]) ? (value as T[number]) : null;

/** Whole units with thousands separators, from a non-negative decimal string ("281000000" → "2,810,000"). */
function group(whole: bigint) {
  return whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Minor units (fils) to "AED 2,810,000"; cents are shown only when there are any. */
export function formatMinorPrice(minor: string | null | undefined, currency = "AED"): string | null {
  if (minor == null || !/^\d{1,19}$/.test(minor)) return null;
  const value = BigInt(minor);
  const cents = value % BigInt(100);
  const whole = group(value / BigInt(100));
  return `${currency} ${cents === BigInt(0) ? whole : `${whole}.${cents.toString().padStart(2, "0")}`}`;
}

/** Whole currency units per area unit, rounded ("1,196"). */
export function pricePerArea(minor: string | null | undefined, area: number | null | undefined): string | null {
  if (minor == null || !/^\d{1,19}$/.test(minor) || !area || area <= 0) return null;
  const perUnit = Math.round(Number(BigInt(minor)) / 100 / area);
  return Number.isFinite(perUnit) ? group(BigInt(perUnit)) : null;
}

const isPhoto = (media: Media) => (media.mediaKind ?? "PROPERTY_PHOTO") === "PROPERTY_PHOTO" && (!media.contentType || media.contentType.startsWith("image/"));

function placeOf(row: { community?: string | null; area?: string | null; city?: string | null; emirate?: string | null }) {
  return clean(row.community) ?? clean(row.area) ?? clean(row.city) ?? (row.emirate && row.emirate in emirateLabels ? emirateLabels[row.emirate as keyof typeof emirateLabels] : null);
}

function fullPlace(row: { community?: string | null; city?: string | null; emirate?: string | null }) {
  const emirate = row.emirate && row.emirate in emirateLabels ? emirateLabels[row.emirate as keyof typeof emirateLabels] : null;
  const parts = [clean(row.community), clean(row.city), emirate].filter((part): part is string => Boolean(part));
  return parts.length ? [...new Set(parts)].join(", ") : null;
}

export function toMobilePropertyItem(row: InventoryPropertyRow): MobileInventoryItem {
  return {
    id: row.id,
    kind: "property",
    propertyId: row.id,
    reference: row.propertyReference,
    name: clean(row.project?.projectName) ?? clean(row.building?.name) ?? row.propertyReference,
    price: formatMinorPrice(row.referencePriceMinor),
    rentalPeriod: null,
    propertyType: pick(PROPERTY_TYPES, row.propertyType, "APARTMENT"),
    marketType: pick(MARKET_TYPES, row.marketType, "SECONDARY"),
    purpose: null,
    bedrooms: row.bedrooms ?? null,
    bathrooms: row.bathrooms ?? null,
    area: row.builtUpArea ?? null,
    areaUnit: pick(AREA_UNITS, row.areaUnit, "SQFT"),
    place: placeOf(row),
    status: row.inventoryStatus,
    coverMediaId: row.inventoryMedias_on_property.find(isPhoto)?.id ?? null,
  };
}

export function toMobileListingItem(row: InventoryListingRow): MobileInventoryItem {
  const { property } = row;
  return {
    id: row.id,
    kind: "listing",
    propertyId: row.propertyId,
    reference: row.listingReference,
    name: clean(property.project?.projectName) ?? clean(property.building?.name) ?? (clean(row.title) ?? row.listingReference),
    price: formatMinorPrice(row.askingPriceMinor, row.currency || "AED"),
    rentalPeriod: optionalPick(RENTAL_PERIODS, row.rentalPeriod),
    propertyType: pick(PROPERTY_TYPES, property.propertyType, "APARTMENT"),
    marketType: pick(MARKET_TYPES, row.marketType, "SECONDARY"),
    purpose: optionalPick(LISTING_PURPOSES, row.listingPurpose),
    bedrooms: property.bedrooms ?? null,
    bathrooms: property.bathrooms ?? null,
    area: property.builtUpArea ?? null,
    areaUnit: pick(AREA_UNITS, property.areaUnit, "SQFT"),
    place: placeOf(property),
    status: row.listingStatus,
    coverMediaId: property.inventoryMedias_on_property[0]?.id ?? null,
  };
}

export function toMobileInventoryList(input: {
  companyId: string; view: MobileInventoryQuery["view"]; page: number;
  properties: { rows: readonly InventoryPropertyRow[]; total: number; hasNext: boolean };
  listings: { rows: readonly InventoryListingRow[]; total: number; hasNext: boolean };
}): MobileInventoryList {
  const current = input.view === "properties" ? input.properties : input.listings;
  return {
    companyId: canonicalUuid(input.companyId),
    view: input.view,
    items: input.view === "properties" ? input.properties.rows.map(toMobilePropertyItem) : input.listings.rows.map(toMobileListingItem),
    total: current.total,
    page: input.page,
    hasNext: current.hasNext,
    counts: { properties: input.properties.total, listings: input.listings.total },
  };
}

/** A pin as the web's map read returns it: the row's fields and the display location (never the raw point). */
export type InventoryPropertyPin = Omit<InventoryPropertyRow, "inventoryMedias_on_property"> & { coverMediaId: string | null; location: DisplayLocation };
export type InventoryListingPin = Omit<InventoryListingRow, "propertyId" | "property"> & {
  location: DisplayLocation;
  property: { id: string; propertyReference: string; propertyType: string; bedrooms?: number | null; emirate?: string | null; city?: string | null; community?: string | null; project?: { projectName: string } | null; coverMediaId: string | null };
};

function shownLocation({ precision, latitude, longitude, radiusMeters }: DisplayLocation): MobileInventoryMap["pins"][number]["location"] | null {
  if (precision === "NONE" || latitude == null || longitude == null) return null;
  return { precision, latitude, longitude, radiusMeters };
}

export function toMobileInventoryMap(input: { companyId: string; total: number; mappedAll: number; hasMore: boolean } & (
  | { view: "properties"; pins: readonly InventoryPropertyPin[] }
  | { view: "listings"; pins: readonly InventoryListingPin[] }
)): MobileInventoryMap {
  const rows = input.view === "properties"
    ? input.pins.map(({ coverMediaId, location, ...row }) => ({
      item: toMobilePropertyItem({ ...row, inventoryMedias_on_property: coverMediaId ? [{ id: coverMediaId }] : [] }), location: shownLocation(location),
    }))
    : input.pins.map(({ location, property: { coverMediaId, ...property }, ...row }) => ({
      // The web's listing pins carry no size; the card shows the rest.
      item: toMobileListingItem({ ...row, propertyId: property.id, property: { ...property, areaUnit: "SQFT", inventoryMedias_on_property: coverMediaId ? [{ id: coverMediaId }] : [] } }), location: shownLocation(location),
    }));
  return {
    companyId: canonicalUuid(input.companyId),
    view: input.view,
    pins: rows.flatMap(({ item, location }) => (location ? [{ item, location }] : [])),
    total: input.total,
    mapped: input.mappedAll,
    hasMore: input.hasMore,
  };
}

const typeNames: Record<(typeof PROPERTY_TYPES)[number], string> = {
  APARTMENT: "apartment", VILLA: "villa", TOWNHOUSE: "townhouse", PENTHOUSE: "penthouse", PLOT: "plot",
  COMMERCIAL: "commercial unit", OFFICE: "office", RETAIL: "retail unit", WAREHOUSE: "warehouse",
};

/** "3-bed townhouse, Marisol Yas Gardens"; "Studio apartment"; "Office, Bay Square". */
export function propertyTitle(input: { propertyType: (typeof PROPERTY_TYPES)[number]; bedrooms: number | null; name: string | null }) {
  const type = typeNames[input.propertyType];
  const residential = ["APARTMENT", "VILLA", "TOWNHOUSE", "PENTHOUSE"].includes(input.propertyType);
  const head = residential && input.bedrooms === 0 ? `Studio ${type}`
    : residential && input.bedrooms != null ? `${input.bedrooms}-bed ${type}`
      : type.charAt(0).toUpperCase() + type.slice(1);
  return input.name ? `${head}, ${input.name}` : head;
}

/** A listing that is on the market decides "For sale" or "For rent". */
const LIVE_LISTINGS = new Set(["ACTIVE", "APPROVED", "UNDER_OFFER"]);

export function toMobilePropertyDetail(data: InventoryPropertyDetail): MobilePropertyDetail {
  const { property } = data;
  const item = toMobilePropertyItem(property);
  const name = clean(property.project?.projectName) ?? clean(property.building?.name);
  const live = data.listings.find(listing => LIVE_LISTINGS.has(listing.listingStatus));
  const { display } = data.location;
  const shown = display.precision !== "NONE" && display.latitude != null && display.longitude != null;
  return {
    companyId: canonicalUuid(data.company.id),
    property: {
      id: property.id,
      reference: property.propertyReference,
      title: propertyTitle({ propertyType: item.propertyType, bedrooms: item.bedrooms, name }),
      price: item.price,
      pricePerArea: pricePerArea(property.referencePriceMinor, property.builtUpArea),
      currency: "AED",
      propertyType: item.propertyType,
      marketType: item.marketType,
      status: pick(INVENTORY_STATUSES, property.inventoryStatus, "DRAFT"),
      purpose: optionalPick(LISTING_PURPOSES, live?.listingPurpose),
      bedrooms: item.bedrooms,
      bathrooms: item.bathrooms,
      area: item.area,
      areaUnit: item.areaUnit,
      unitNumber: clean(property.unitNumber),
      place: fullPlace(property),
      project: property.project ? { id: property.project.id, name: property.project.projectName } : null,
      developer: property.project?.developer ? { id: property.project.developer.id, name: property.project.developer.name } : null,
      building: clean(property.building?.name),
      agent: memberName(property.assignedMembership),
      photoIds: [...property.inventoryMedias_on_property.filter(isPhoto)]
        .sort((a, b) => Number(Boolean(b.isCover)) - Number(Boolean(a.isCover)))
        .map(media => media.id),
    },
    listings: data.listings.map(listing => ({
      id: listing.id,
      reference: listing.listingReference,
      title: listing.title,
      purpose: pick(LISTING_PURPOSES, listing.listingPurpose, "SALE"),
      price: formatMinorPrice(listing.askingPriceMinor, listing.currency || "AED"),
      rentalPeriod: optionalPick(RENTAL_PERIODS, listing.rentalPeriod),
      status: pick(LISTING_STATUSES, listing.listingStatus, "DRAFT"),
    })),
    location: shown ? {
      precision: display.precision === "EXACT" ? "EXACT" : "APPROXIMATE",
      latitude: display.latitude!,
      longitude: display.longitude!,
      radiusMeters: display.radiusMeters,
    } : null,
  };
}
