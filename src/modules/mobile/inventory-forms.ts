import { z } from "zod";

import { agentListingStatuses, allowedListingTransitions, inventoryTransitions } from "../inventory/transitions";
import { emirateLabels, emirates, mapDisplayModeLabels, mapDisplayModes, parseMapDisplayMode } from "../maps/geo";
import { canonicalUuid } from "../organizations/server/identifiers";
import { COMPANY_ROLES } from "./api";
import { AREA_UNITS, INVENTORY_STATUSES, LISTING_PURPOSES, LISTING_STATUSES, MARKET_TYPES, PROPERTY_TYPES, RENTAL_PERIODS } from "./inventory";

/**
 * Adding and editing properties and listings on the phone. Saves go through the web's own endpoints
 * (POST /api/inventory/{properties|listings}, PATCH …/[id], POST …/listings/[id]/status), whose
 * schemas and rules decide; the checks here only word the same limits next to each field, and
 * tests/mobile-inventory-forms.test.ts holds them to the server's schemas.
 *
 * The web's PATCH takes the whole record. The app therefore reads the record again just before
 * saving and changes only what the member changed (`mergeChanges`), so work done meanwhile on the
 * web, and what the phone does not show (the map pin), is kept.
 */

const id = z.string().min(1).transform(canonicalUuid);
const text = z.string().nullish();
const number = z.number().nullish();
const member = z.object({ email: z.string(), userProfile: z.object({ displayName: z.string() }).nullish() }).nullish();

/* ---------- What the server answers ---------- */

/** GET /api/inventory/properties/[id], the fields the form holds or must send back untouched. */
export const propertyRecordSchema = z.object({
  id, organizationId: id, propertyReference: z.string(),
  projectId: id.nullish(), project: z.object({ projectName: z.string() }).nullish(),
  buildingId: id.nullish(), building: z.object({ name: z.string() }).nullish(),
  unitNumber: text, propertyType: z.enum(PROPERTY_TYPES), marketType: z.enum(MARKET_TYPES),
  bedrooms: number, bathrooms: number, floorNumber: number, builtUpArea: number, plotArea: number, areaUnit: z.enum(AREA_UNITS),
  furnishedStatus: text, parkingSpaces: number, view: text,
  emirate: text, city: text, community: text, area: text, address: text,
  latitude: number, longitude: number, googlePlaceId: text, mapDisplayMode: text,
  referencePriceMinor: text, internalNotes: text, ownershipReference: text, mandateReference: text,
  assignedMembershipId: id.nullish(), assignedMembership: member,
  occupancyStatus: z.string(), inventoryStatus: z.enum(INVENTORY_STATUSES),
});
export type PropertyRecord = z.infer<typeof propertyRecordSchema>;

/** GET /api/inventory/listings/[id]. */
export const listingRecordSchema = z.object({
  id, organizationId: id, propertyId: id, listingReference: z.string(),
  listingPurpose: z.enum(LISTING_PURPOSES), marketType: z.enum(MARKET_TYPES),
  title: z.string(), description: text, askingPriceMinor: z.string(), currency: z.string(), rentalPeriod: z.enum(RENTAL_PERIODS).nullish(),
  assignedMembershipId: id.nullish(), assignedMembership: member,
  listingStatus: z.enum(LISTING_STATUSES), publicationStatus: z.string(),
  advertisingPermitNumber: text, permitExpiryDate: text, permitVerificationUrl: text,
});
export type ListingRecord = z.infer<typeof listingRecordSchema>;

/** GET /api/mobile/inventory/options: who a property or listing can be given to. */
export const inventoryOptionsSchema = z.object({
  companyId: z.string().min(1),
  role: z.enum(COMPANY_ROLES),
  /** The member asking: an agent's own listings are assigned to them. */
  membershipId: z.string().min(1),
  /** Active agents, for owners and administrators; empty for agents. */
  agents: z.array(z.object({ id: z.string().min(1), name: z.string() })),
});
export type InventoryOptions = z.infer<typeof inventoryOptionsSchema>;

type AgentRow = { id: string; email: string; userProfile?: { displayName: string } | null };
export function toInventoryOptions(input: { companyId: string; role: InventoryOptions["role"]; membershipId: string; agents: readonly AgentRow[] }): InventoryOptions {
  return {
    companyId: canonicalUuid(input.companyId), role: input.role, membershipId: canonicalUuid(input.membershipId),
    agents: input.agents.map(row => ({ id: canonicalUuid(row.id), name: row.userProfile?.displayName.trim() || row.email })),
  };
}

/** GET /api/inventory/buildings?projectId= */
export const projectBuildingsSchema = z.object({ buildings: z.array(z.object({ id, name: z.string() })) });

export const savedPropertySchema = z.object({ property: z.object({ id }) });
export const savedListingSchema = z.object({ propertyListing: z.object({ id }) });

/* ---------- Who may do what (the server decides again) ---------- */

/** Properties are added and edited by owners and administrators. */
export const canManageInventory = (role: string) => role === "OWNER" || role === "ADMIN";
/** Agents may also add listings to the properties assigned to them. */
export const canAddListing = (role: string) => canManageInventory(role) || role === "AGENT";
/** Agents see only their own listings, and may change them until they are approved. */
export const canEditListing = (role: string, status: string) => canManageInventory(role) || (role === "AGENT" && agentListingStatuses.includes(status));
/** The next steps for a listing. An agent is only ever shown listings assigned to them. */
export const listingSteps = (role: string, status: string) => allowedListingTransitions(status, role, true);

/** A step in the words of the action ("Submit for Review"), as on the web. */
export function listingStepLabel(from: string, to: string): string {
  switch (to) {
    case "PENDING_REVIEW": return "Submit for Review";
    case "DRAFT": return "Return to Draft";
    case "APPROVED": return "Approve";
    case "ACTIVE": return from === "PAUSED" ? "Resume" : "Activate";
    case "PAUSED": return "Pause";
    case "CLOSED": return "Close";
    default: return "Archive";
  }
}

/** Steps that cannot be taken back are asked about first. */
export const listingStepWarning = (to: string): string | null =>
  to === "ARCHIVED" ? "Archived listings cannot be reopened." : to === "CLOSED" ? "Closed listings can only be archived afterwards." : null;

export const LISTING_STATUS_LABELS: Record<(typeof LISTING_STATUSES)[number], string> = {
  DRAFT: "Draft", PENDING_REVIEW: "Pending review", APPROVED: "Approved", ACTIVE: "Active", PAUSED: "Paused", CLOSED: "Closed", ARCHIVED: "Archived",
  UNDER_OFFER: "Under offer", SOLD: "Sold", RENTED: "Rented", WITHDRAWN: "Withdrawn", EXPIRED: "Expired",
};

/* ---------- Choices, in words ---------- */

type Options = readonly { value: string; label: string }[];
const options = (labels: Record<string, string>): Options => Object.entries(labels).map(([value, label]) => ({ value, label }));

export const PROPERTY_TYPE_OPTIONS = options({ APARTMENT: "Apartment", VILLA: "Villa", TOWNHOUSE: "Townhouse", PENTHOUSE: "Penthouse", PLOT: "Plot", COMMERCIAL: "Commercial", OFFICE: "Office", RETAIL: "Retail", WAREHOUSE: "Warehouse" });
export const MARKET_OPTIONS = options({ SECONDARY: "Ready", OFF_PLAN: "Off plan" });
export const INVENTORY_STATUS_OPTIONS = options({ DRAFT: "Draft", AVAILABLE: "Available", RESERVED: "Reserved", SOLD: "Sold", RENTED: "Rented", INACTIVE: "Inactive" });
export const OCCUPANCY_OPTIONS = options({ VACANT: "Vacant", OCCUPIED: "Occupied", TENANTED: "Tenanted", UNDER_CONSTRUCTION: "Under construction" });
export const FURNISHED_OPTIONS = options({ "": "Not recorded", FURNISHED: "Furnished", SEMI_FURNISHED: "Semi-furnished", UNFURNISHED: "Unfurnished" });
export const AREA_UNIT_OPTIONS = options({ SQFT: "Sq ft", SQM: "Sq m" });
export const EMIRATE_OPTIONS: Options = [{ value: "", label: "Not recorded" }, ...emirates.map(value => ({ value, label: emirateLabels[value] }))];
export const MAP_DISPLAY_OPTIONS: Options = mapDisplayModes.map(value => ({ value, label: mapDisplayModeLabels[value].label }));
export const PURPOSE_OPTIONS = options({ SALE: "For sale", RENT: "For rent" });
export const RENTAL_PERIOD_OPTIONS = options({ YEARLY: "Per year", MONTHLY: "Per month" });
export const PUBLICATION_OPTIONS = options({ NOT_PUBLISHED: "Not assessed", READY: "Ready for internal review" });

export const optionLabel = (list: Options, value: string) => list.find(option => option.value === value)?.label ?? value;

/** A new property may start anywhere; a saved one keeps its status or takes a step the server allows. */
export function inventoryStatusChoices(saved: string | null): Options {
  return saved === null ? INVENTORY_STATUS_OPTIONS : INVENTORY_STATUS_OPTIONS.filter(option => option.value === saved || inventoryTransitions[saved]?.includes(option.value));
}

/* ---------- Typed values to what is stored ---------- */

/** "2,810,000" or "2810000.50" to minor units; null when empty, undefined when it is not a price. */
export function minorFromMajor(value: string): string | null | undefined {
  const plain = value.replace(/[\s,]/g, "");
  if (!plain) return null;
  if (!/^\d{1,16}(?:\.\d{1,2})?$/.test(plain)) return undefined;
  const [whole = "0", cents = ""] = plain.split(".");
  return BigInt(whole + cents.padEnd(2, "0")).toString();
}

export function majorFromMinor(minor: string | null | undefined): string {
  if (!minor || !/^\d+$/.test(minor)) return "";
  const digits = minor.padStart(3, "0");
  const cents = digits.slice(-2);
  const whole = digits.slice(0, -2).replace(/^0+(?=\d)/, "");
  return cents === "00" ? whole : `${whole}.${cents}`;
}

type Errors<F extends string> = Partial<Record<F, string>>;
export type FormBody<F extends string> = { ok: true; body: Record<string, unknown> } | { ok: false; message: string; fieldErrors: Errors<F> };
const CHECK = "Check the highlighted fields and try again.";

/** Reads one form's fields and collects what is wrong with them. */
function reader<F extends string>(values: Record<F, unknown>) {
  const errors: Errors<F> = {};
  const raw = (field: F) => String(values[field] ?? "").trim();
  return {
    errors,
    required(field: F, max: number, min = 1) {
      const value = raw(field);
      if (value.length < min || value.length > max) errors[field] = value.length > max ? `Use up to ${max.toLocaleString("en-US")} characters.` : min > 1 ? `Enter at least ${min} characters.` : "This is required.";
      return value;
    },
    optional(field: F, max: number) {
      const value = raw(field);
      if (value.length > max) errors[field] = `Use up to ${max.toLocaleString("en-US")} characters.`;
      return value || null;
    },
    number(field: F, { max, whole = false, positive = false }: { max: number; whole?: boolean; positive?: boolean }) {
      const value = raw(field).replace(/[\s,]/g, "");
      if (!value) return null;
      const parsed = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
      if (Number.isNaN(parsed)) { errors[field] = "Enter a number."; return null; }
      if (whole && !Number.isInteger(parsed)) errors[field] = "Enter a whole number.";
      else if (positive && parsed <= 0) errors[field] = "Enter a number above zero, or leave it empty.";
      else if (parsed > max) errors[field] = `Enter up to ${max.toLocaleString("en-US")}.`;
      return parsed;
    },
    price(field: F, required = false) {
      const minor = minorFromMajor(raw(field));
      if (minor === undefined) { errors[field] = "Enter an amount with up to two decimal places."; return null; }
      if (minor === null && required) errors[field] = "Enter the asking price.";
      return minor;
    },
  };
}

function finish<F extends string>(errors: Errors<F>, body: Record<string, unknown>): FormBody<F> {
  return Object.keys(errors).length ? { ok: false, message: CHECK, fieldErrors: errors } : { ok: true, body };
}

/* ---------- The property form ---------- */

/** A record chosen from a list, with the name it is shown by. */
export interface Picked { id: string; name: string }

export interface PropertyFormValues {
  reference: string; propertyType: string; marketType: string; project: Picked | null; building: Picked | null; unitNumber: string;
  price: string; status: string; occupancy: string; agent: Picked | null;
  bedrooms: string; bathrooms: string; floorNumber: string; builtUpArea: string; plotArea: string; areaUnit: string; furnished: string; parkingSpaces: string; view: string;
  emirate: string; city: string; community: string; area: string; address: string; mapDisplay: string;
  internalNotes: string; ownershipReference: string; mandateReference: string;
}
export type PropertyFormField = keyof PropertyFormValues;

const str = (value: string | number | null | undefined) => (value == null ? "" : String(value));
const agentOf = (record: { assignedMembershipId?: string | null; assignedMembership?: z.infer<typeof member> } | null): Picked | null =>
  record?.assignedMembershipId ? { id: record.assignedMembershipId, name: record.assignedMembership?.userProfile?.displayName.trim() || record.assignedMembership?.email || "Assigned agent" } : null;

export function initialPropertyValues(record: PropertyRecord | null): PropertyFormValues {
  return {
    reference: str(record?.propertyReference), propertyType: record?.propertyType ?? "APARTMENT", marketType: record?.marketType ?? "SECONDARY",
    project: record?.projectId ? { id: record.projectId, name: record.project?.projectName ?? "Project" } : null,
    building: record?.buildingId ? { id: record.buildingId, name: record.building?.name ?? "Building" } : null,
    unitNumber: str(record?.unitNumber),
    price: majorFromMinor(record?.referencePriceMinor), status: record?.inventoryStatus ?? "DRAFT", occupancy: record?.occupancyStatus ?? "VACANT", agent: agentOf(record),
    bedrooms: str(record?.bedrooms), bathrooms: str(record?.bathrooms), floorNumber: str(record?.floorNumber),
    builtUpArea: str(record?.builtUpArea), plotArea: str(record?.plotArea), areaUnit: record?.areaUnit ?? "SQFT",
    furnished: str(record?.furnishedStatus), parkingSpaces: str(record?.parkingSpaces), view: str(record?.view),
    emirate: str(record?.emirate), city: str(record?.city), community: str(record?.community), area: str(record?.area), address: str(record?.address),
    mapDisplay: record ? parseMapDisplayMode(record.mapDisplayMode, "HIDDEN") : "APPROXIMATE",
    internalNotes: str(record?.internalNotes), ownershipReference: str(record?.ownershipReference), mandateReference: str(record?.mandateReference),
  };
}

/** The fields the form sends. The map pin is not among them: it is placed on the web, and kept. */
export function propertyBody(values: PropertyFormValues): FormBody<PropertyFormField> {
  const read = reader(values);
  return finish(read.errors, {
    propertyReference: read.required("reference", 80), propertyType: values.propertyType, marketType: values.marketType,
    projectId: values.project?.id ?? null, buildingId: values.project ? values.building?.id ?? null : null, unitNumber: read.optional("unitNumber", 80),
    referencePriceMinor: read.price("price"), inventoryStatus: values.status, occupancyStatus: values.occupancy, assignedMembershipId: values.agent?.id ?? null,
    bedrooms: read.number("bedrooms", { max: 100, whole: true }), bathrooms: read.number("bathrooms", { max: 100 }), floorNumber: read.number("floorNumber", { max: 300, whole: true }),
    builtUpArea: read.number("builtUpArea", { max: 100_000_000, positive: true }), plotArea: read.number("plotArea", { max: 100_000_000, positive: true }), areaUnit: values.areaUnit,
    furnishedStatus: values.furnished || null, parkingSpaces: read.number("parkingSpaces", { max: 1000, whole: true }), view: read.optional("view", 120),
    emirate: values.emirate || null, city: read.optional("city", 120), community: read.optional("community", 160), area: read.optional("area", 160), address: read.optional("address", 1000),
    mapDisplayMode: values.mapDisplay,
    internalNotes: read.optional("internalNotes", 4000), ownershipReference: read.optional("ownershipReference", 160), mandateReference: read.optional("mandateReference", 160),
  });
}

/* ---------- The listing form ---------- */

export interface ListingFormValues {
  reference: string; purpose: string; rentalPeriod: string; marketType: string; title: string; description: string; price: string;
  agent: Picked | null; publication: string; permitNumber: string; permitExpiry: string; permitUrl: string;
}
export type ListingFormField = keyof ListingFormValues;

/** A saved listing's values, or a new one's, started from its property. */
export function initialListingValues(record: ListingRecord | null, property: { title: string; marketType: string; price: string | null; agent: Picked | null } | null): ListingFormValues {
  return {
    reference: str(record?.listingReference), purpose: record?.listingPurpose ?? "SALE", rentalPeriod: record?.rentalPeriod ?? "YEARLY",
    marketType: record?.marketType ?? property?.marketType ?? "SECONDARY", title: record?.title ?? property?.title ?? "", description: str(record?.description),
    price: majorFromMinor(record ? record.askingPriceMinor : property?.price), agent: record ? agentOf(record) : property?.agent ?? null,
    publication: record?.publicationStatus ?? "NOT_PUBLISHED", permitNumber: str(record?.advertisingPermitNumber), permitExpiry: str(record?.permitExpiryDate).slice(0, 10), permitUrl: str(record?.permitVerificationUrl),
  };
}

const isWebAddress = (value: string) => z.url({ protocol: /^https?$/ }).max(2048).safeParse(value).success;

/** The fields the form sends; the property, currency and status travel with them (`newListingBody`, `mergeChanges`). */
export function listingBody(values: ListingFormValues): FormBody<ListingFormField> {
  const read = reader(values);
  const permitExpiryDate = read.optional("permitExpiry", 10);
  if (permitExpiryDate && !z.iso.date().safeParse(permitExpiryDate).success) read.errors.permitExpiry = "Enter the date as year-month-day, such as 2027-03-31.";
  const permitVerificationUrl = read.optional("permitUrl", 2048);
  if (permitVerificationUrl && !isWebAddress(permitVerificationUrl)) read.errors.permitUrl = "Enter a full web address, starting with https://.";
  return finish(read.errors, {
    listingReference: read.required("reference", 80), listingPurpose: values.purpose, rentalPeriod: values.purpose === "RENT" ? values.rentalPeriod : null,
    marketType: values.marketType, title: read.required("title", 180, 2), description: read.optional("description", 4000), askingPriceMinor: read.price("price", true),
    assignedMembershipId: values.agent?.id ?? null, publicationStatus: values.publication,
    advertisingPermitNumber: read.optional("permitNumber", 120), permitExpiryDate, permitVerificationUrl,
  });
}

/** A new listing starts as a draft of its property. */
export const newListingBody = (body: Record<string, unknown>, propertyId: string): Record<string, unknown> => ({ ...body, propertyId: canonicalUuid(propertyId), currency: "AED", listingStatus: "DRAFT" });

/* ---------- Saving an edit ---------- */

const FIELD_NAMES: Record<string, string> = {
  propertyReference: "the reference", listingReference: "the reference", referencePriceMinor: "the price", askingPriceMinor: "the price", inventoryStatus: "the status",
  assignedMembershipId: "the agent", projectId: "the project", buildingId: "the building", title: "the title", description: "the description", internalNotes: "the notes",
};

/** Fields that only make sense together: changing one sends both as the member sees them. */
const TOGETHER = [["projectId", "buildingId"], ["listingPurpose", "rentalPeriod"]];

export type Merge = { ok: true; body: Record<string, unknown>; changed: boolean } | { ok: false; message: string };

/**
 * What the web's PATCH takes: the record as it is now, with only the member's changes on it.
 * `opened`, `latest` and `next` are bodies built the same way, so equal means unchanged. A field
 * both the member and someone else changed is not overwritten; the member is told which.
 */
export function mergeChanges(opened: Record<string, unknown>, latest: Record<string, unknown>, next: Record<string, unknown>): Merge {
  const changed = new Set(Object.keys(next).filter(key => next[key] !== opened[key]));
  for (const pair of TOGETHER) if (pair.some(key => changed.has(key))) pair.forEach(key => { if (key in next) changed.add(key); });
  const clash = [...changed].filter(key => latest[key] !== opened[key] && latest[key] !== next[key]);
  if (clash.length) {
    const names = [...new Set(clash.map(key => FIELD_NAMES[key]).filter(Boolean))];
    return { ok: false, message: `Someone else changed ${names.length ? names.join(" and ") : "the same details"} while you were editing. Close the form and open it again to see the latest.` };
  }
  return { ok: true, body: { ...latest, ...Object.fromEntries([...changed].map(key => [key, next[key]])) }, changed: changed.size > 0 };
}

const storedBody = <F extends string>(body: FormBody<F>) => (body.ok ? body.body : null);

/** A stored property as a body, with the map pin the form never touches; null when it holds something the rules refuse. */
export function propertyRecordBody(record: PropertyRecord): Record<string, unknown> | null {
  const body = storedBody(propertyBody(initialPropertyValues(record)));
  return body && { ...body, latitude: record.latitude ?? null, longitude: record.longitude ?? null, googlePlaceId: record.googlePlaceId ?? null };
}

/** A stored listing as a body, with its property, currency and status. */
export function listingRecordBody(record: ListingRecord): Record<string, unknown> | null {
  const body = storedBody(listingBody(initialListingValues(record, null)));
  return body && { ...body, propertyId: record.propertyId, currency: record.currency, listingStatus: record.listingStatus };
}
