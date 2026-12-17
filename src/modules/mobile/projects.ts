import { z } from "zod";

import { emirateLabels, type DisplayLocation } from "../maps/geo";
import { canonicalUuid } from "../organizations/server/identifiers";
import { formatMinorPrice, INVENTORY_STATUSES, PROPERTY_TYPES } from "./inventory";

/**
 * Projects and developers for the mobile app (GET /api/mobile/projects..., /api/mobile/developers...),
 * read-only. Built from the web's own inventory reads, so the web's rules hold: managers are refused
 * inventory, archived records are left out, and a project's exact map point is only given to members
 * who can edit it (the web's presentMapLocation). Creating and editing stays on the web.
 */

const id = z.string().min(1);
const text = z.string().nullable();
const count = z.number().int().nonnegative();

export const PROJECT_STATUSES = ["DRAFT", "ACTIVE", "INACTIVE", "COMPLETED"] as const;
export const CONSTRUCTION_STATUSES = ["PLANNING", "LAUNCHED", "UNDER_CONSTRUCTION", "COMPLETED", "ON_HOLD"] as const;
export const PROJECTS_PAGE_SIZE = 25;

export const constructionLabels: Record<(typeof CONSTRUCTION_STATUSES)[number], string> = {
  PLANNING: "Planning", LAUNCHED: "Launched", UNDER_CONSTRUCTION: "Under construction", COMPLETED: "Completed", ON_HOLD: "On hold",
};

export const mobileDirectoryQuerySchema = z.strictObject({
  search: z.string().trim().max(120).default(""),
  page: z.coerce.number().int().min(1).max(400).default(1),
});
export type MobileDirectoryQuery = z.infer<typeof mobileDirectoryQuerySchema>;

export const mobileProjectSummarySchema = z.object({
  id,
  name: z.string(),
  code: text,
  developer: z.object({ id, name: z.string() }).nullable(),
  /** Where it is ("Dubai Hills Estate, Dubai"). */
  place: text,
  projectStatus: z.enum(PROJECT_STATUSES),
  constructionStatus: z.enum(CONSTRUCTION_STATUSES).nullable(),
  /** "From AED 1,250,000". */
  startingPrice: text,
  /** The expected (or actual) handover date, ISO. */
  handoverDate: text,
  handedOver: z.boolean(),
  totalUnits: count.nullable(),
  availableUnits: count,
});
export type MobileProjectSummary = z.infer<typeof mobileProjectSummarySchema>;

export const mobileProjectListSchema = z.object({
  companyId: id,
  projects: z.array(mobileProjectSummarySchema),
  total: count,
  page: z.number().int().positive(),
  hasNext: z.boolean(),
});
export type MobileProjectList = z.infer<typeof mobileProjectListSchema>;

const unitSchema = z.object({
  id,
  reference: z.string(),
  unitNumber: text,
  propertyType: z.enum(PROPERTY_TYPES),
  bedrooms: count.nullable(),
  building: text,
  status: z.enum(INVENTORY_STATUSES),
});
export type MobileProjectUnit = z.infer<typeof unitSchema>;

export const mobileProjectDetailSchema = z.object({
  companyId: id,
  project: mobileProjectSummarySchema.extend({
    description: text,
    address: text,
    launchDate: text,
    /** Shown only as precisely as the web allows this member ("approximate" hides the exact point). */
    location: z.object({ latitude: z.number(), longitude: z.number(), approximate: z.boolean() }).nullable(),
  }),
  units: z.array(unitSchema),
  unitsTotal: count,
});
export type MobileProjectDetail = z.infer<typeof mobileProjectDetailSchema>;

export const mobileDeveloperSummarySchema = z.object({
  id,
  name: z.string(),
  country: text,
  website: text,
  projectCount: count,
  active: z.boolean(),
});
export type MobileDeveloperSummary = z.infer<typeof mobileDeveloperSummarySchema>;

export const mobileDeveloperListSchema = z.object({
  companyId: id,
  developers: z.array(mobileDeveloperSummarySchema),
  total: count,
  page: z.number().int().positive(),
  hasNext: z.boolean(),
});
export type MobileDeveloperList = z.infer<typeof mobileDeveloperListSchema>;

export const mobileDeveloperDetailSchema = z.object({
  companyId: id,
  developer: mobileDeveloperSummarySchema.extend({
    description: text,
    email: text,
    phone: text,
    headOffice: text,
  }),
  projects: z.array(mobileProjectSummarySchema),
  projectsTotal: count,
});
export type MobileDeveloperDetail = z.infer<typeof mobileDeveloperDetailSchema>;

/* The web read rows these are built from (only the fields used). */
export interface ProjectRow {
  id: string; projectName: string; projectCode?: string | null; developerId?: string | null; developer?: { name: string } | null;
  community?: string | null; area?: string | null; city?: string | null; emirate?: string | null;
  projectStatus: string; constructionStatus?: string | null; startingPriceMinor?: string | null; currency?: string | null;
  expectedHandoverDate?: string | null; actualHandoverDate?: string | null; totalUnits?: number | null;
  /** An aggregate: one row holding the count of available, unarchived units. */
  properties_on_project?: { _count: number }[] | null;
}
export interface ProjectDetailRow extends ProjectRow { description?: string | null; marketingDescription?: string | null; address?: string | null; launchDate?: string | null }
export interface UnitRow {
  id: string; propertyReference: string; unitNumber?: string | null; propertyType: string; bedrooms?: number | null;
  building?: { name: string } | null; inventoryStatus: string;
}
export interface DeveloperRow {
  id: string; name: string; country?: string | null; website?: string | null; status?: string | null;
  /** An aggregate: one row holding the count of unarchived projects. */
  projects_on_developer?: { _count: number }[] | null;
}
export interface DeveloperDetailRow extends DeveloperRow { description?: string | null; email?: string | null; phone?: string | null; headOfficeAddress?: string | null }

const clean = (value: string | null | undefined) => value?.trim() || null;
const oneOf = <T extends readonly string[]>(values: T, value: string | null | undefined, fallback: T[number]): T[number] =>
  (values as readonly string[]).includes(value ?? "") ? (value as T[number]) : fallback;
const optionalOneOf = <T extends readonly string[]>(values: T, value: string | null | undefined): T[number] | null =>
  (values as readonly string[]).includes(value ?? "") ? (value as T[number]) : null;

/** "Dubai Hills Estate, Dubai": the most specific place, then the emirate. */
export function projectPlace(row: Pick<ProjectRow, "community" | "area" | "city" | "emirate">): string | null {
  const local = clean(row.community) ?? clean(row.area) ?? clean(row.city);
  const emirate = row.emirate && row.emirate in emirateLabels ? emirateLabels[row.emirate as keyof typeof emirateLabels] : null;
  return [local, emirate].filter((part, index, parts) => part && parts.indexOf(part) === index).join(", ") || null;
}

export function toMobileProjectSummary(row: ProjectRow): MobileProjectSummary {
  const price = formatMinorPrice(row.startingPriceMinor, clean(row.currency) ?? "AED");
  return {
    id: canonicalUuid(row.id),
    name: clean(row.projectName) ?? "Unnamed project",
    code: clean(row.projectCode),
    developer: row.developerId && row.developer ? { id: canonicalUuid(row.developerId), name: row.developer.name } : null,
    place: projectPlace(row),
    projectStatus: oneOf(PROJECT_STATUSES, row.projectStatus, "ACTIVE"),
    constructionStatus: optionalOneOf(CONSTRUCTION_STATUSES, row.constructionStatus),
    startingPrice: price ? `From ${price}` : null,
    handoverDate: row.actualHandoverDate ?? row.expectedHandoverDate ?? null,
    handedOver: Boolean(row.actualHandoverDate),
    totalUnits: row.totalUnits ?? null,
    availableUnits: row.properties_on_project?.[0]?._count ?? 0,
  };
}

export function toMobileProjectList(input: { companyId: string; page: number; projects: ProjectRow[]; total: number; hasNext: boolean }): MobileProjectList {
  return { companyId: canonicalUuid(input.companyId), projects: input.projects.map(toMobileProjectSummary), total: input.total, page: input.page, hasNext: input.hasNext };
}

export function toMobileProjectDetail(input: {
  companyId: string; project: ProjectDetailRow; location: { display: DisplayLocation | null } | null; units: { properties: UnitRow[]; total: number };
}): MobileProjectDetail {
  const display = input.location?.display ?? null;
  return {
    companyId: canonicalUuid(input.companyId),
    project: {
      ...toMobileProjectSummary(input.project),
      description: clean(input.project.marketingDescription) ?? clean(input.project.description),
      address: clean(input.project.address),
      launchDate: input.project.launchDate ?? null,
      location: display && display.latitude != null && display.longitude != null
        ? { latitude: display.latitude, longitude: display.longitude, approximate: display.precision !== "EXACT" }
        : null,
    },
    units: input.units.properties.map(unit => ({
      id: canonicalUuid(unit.id),
      reference: unit.propertyReference,
      unitNumber: clean(unit.unitNumber),
      propertyType: oneOf(PROPERTY_TYPES, unit.propertyType, "APARTMENT"),
      bedrooms: unit.bedrooms ?? null,
      building: clean(unit.building?.name),
      status: oneOf(INVENTORY_STATUSES, unit.inventoryStatus, "AVAILABLE"),
    })),
    unitsTotal: input.units.total,
  };
}

export function toMobileDeveloperSummary(row: DeveloperRow): MobileDeveloperSummary {
  return {
    id: canonicalUuid(row.id),
    name: clean(row.name) ?? "Unnamed developer",
    country: clean(row.country),
    website: clean(row.website),
    projectCount: row.projects_on_developer?.[0]?._count ?? 0,
    active: row.status !== "INACTIVE",
  };
}

export function toMobileDeveloperList(input: { companyId: string; page: number; developers: DeveloperRow[]; total: number; hasNext: boolean }): MobileDeveloperList {
  return { companyId: canonicalUuid(input.companyId), developers: input.developers.map(toMobileDeveloperSummary), total: input.total, page: input.page, hasNext: input.hasNext };
}

export function toMobileDeveloperDetail(input: { companyId: string; developer: DeveloperDetailRow; projects: { projects: ProjectRow[]; total: number } }): MobileDeveloperDetail {
  return {
    companyId: canonicalUuid(input.companyId),
    developer: {
      ...toMobileDeveloperSummary(input.developer),
      description: clean(input.developer.description),
      email: clean(input.developer.email),
      phone: clean(input.developer.phone),
      headOffice: clean(input.developer.headOfficeAddress),
    },
    projects: input.projects.projects.map(toMobileProjectSummary),
    projectsTotal: input.projects.total,
  };
}
