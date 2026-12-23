import { z } from "zod";

/*
 * The lead's requirements as the AI captured them, validated before anything is
 * written. Values the AI cannot back with a clear answer are dropped, never guessed.
 * Only empty lead fields are filled; an answer that differs from a value already
 * on the lead becomes a suggestion an agent accepts or discards (decided 2026-11-30).
 */

export const PROPERTY_TYPES = ["APARTMENT", "VILLA", "TOWNHOUSE", "PENTHOUSE", "PLOT", "COMMERCIAL", "OFFICE", "RETAIL", "WAREHOUSE"] as const;
export type RequirementPropertyType = (typeof PROPERTY_TYPES)[number];
export const TRANSACTION_TYPES = ["BUY", "RENT", "INVEST"] as const;
export type RequirementTransactionType = (typeof TRANSACTION_TYPES)[number];
export const FINANCING = ["CASH", "MORTGAGE"] as const;
export const PURPOSES = ["LIVE", "INVEST"] as const;

/** Budgets the server accepts (AED). Anything outside is treated as a mishearing. */
export const BUDGET_RANGE = {min: 1_000, max: 1_000_000_000} as const;

const requirementShape = {
  transactionType: z.enum(TRANSACTION_TYPES).optional(),
  preferredLocation: z.string().trim().min(2).max(160).optional(),
  propertyType: z.enum(PROPERTY_TYPES).optional(),
  bedroomPreference: z.string().trim().min(1).max(40).optional(),
  budgetMin: z.number().min(BUDGET_RANGE.min).max(BUDGET_RANGE.max).optional(),
  budgetMax: z.number().min(BUDGET_RANGE.min).max(BUDGET_RANGE.max).optional(),
  purpose: z.enum(PURPOSES).optional(),
  timeline: z.string().trim().min(1).max(120).optional(),
  financing: z.enum(FINANCING).optional(),
  projectMentioned: z.string().trim().min(1).max(160).optional(),
};

export const requirementsSchema = z.strictObject(requirementShape)
  .refine(value => value.budgetMin === undefined || value.budgetMax === undefined || value.budgetMin <= value.budgetMax, {message: "INVALID_BUDGET_RANGE"});
export type Requirements = z.infer<typeof requirementsSchema>;

const clean = (value: unknown, max = 160) => {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || /^(n\/?a|none|unknown|not (sure|mentioned|provided|stated)|null|-)$/i.test(text)) return undefined;
  return text.slice(0, max);
};

const PROPERTY_WORDS: Array<[RegExp, RequirementPropertyType]> = [
  [/pent ?house/i, "PENTHOUSE"], [/town ?house|town home/i, "TOWNHOUSE"], [/villa/i, "VILLA"],
  [/apartment|flat|studio|condo/i, "APARTMENT"], [/plot|land/i, "PLOT"], [/office/i, "OFFICE"],
  [/retail|shop|showroom/i, "RETAIL"], [/warehouse/i, "WAREHOUSE"], [/commercial/i, "COMMERCIAL"],
];

export function normalizePropertyType(value: unknown): RequirementPropertyType | undefined {
  const text = clean(value, 80);
  if (!text) return undefined;
  const upper = text.toUpperCase().replace(/\s+/g, "_");
  if ((PROPERTY_TYPES as readonly string[]).includes(upper)) return upper as RequirementPropertyType;
  return PROPERTY_WORDS.find(([pattern]) => pattern.test(text))?.[1];
}

export function normalizeTransactionType(value: unknown): RequirementTransactionType | undefined {
  const text = clean(value, 40)?.toLowerCase();
  if (!text) return undefined;
  if (/rent|lease/.test(text)) return "RENT";
  if (/invest/.test(text)) return "INVEST";
  if (/buy|purchase|own/.test(text)) return "BUY";
  return undefined;
}

/** "studio", "2", "two bedrooms", "2 or 3", "3-4", "5+" to a short label; anything else is dropped. */
export function normalizeBedrooms(value: unknown): string | undefined {
  const text = clean(value, 60)?.toLowerCase();
  if (!text) return undefined;
  if (/studio/.test(text)) return "Studio";
  const words: Record<string, string> = {one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7"};
  const digits = text.replace(/\b(one|two|three|four|five|six|seven)\b/g, word => words[word]);
  const numbers = [...digits.matchAll(/\d+/g)].map(match => Number(match[0])).filter(n => n >= 1 && n <= 12);
  if (!numbers.length) return undefined;
  if (/\+|plus|or more|at least/.test(digits) && numbers.length === 1) return `${numbers[0]}+`;
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  return low === high ? String(low) : `${low}-${high}`;
}

const UNIT: Record<string, number> = {k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, mil: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9};

/**
 * Spoken budgets to AED: "1.5 million", "800k", "2 to 3m", "between 900 thousand and 1.2 million",
 * "AED 120,000 a year". A shared unit applies to both ends ("2 to 3m" is 2-3 million).
 */
export function parseBudget(value: unknown): {min?: number; max?: number} {
  if (typeof value === "number") return Number.isFinite(value) ? {min: value, max: value} : {};
  const text = clean(value, 120)?.toLowerCase().replace(/,(?=\d{3}\b)/g, "");
  if (!text) return {};
  const parts = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(k|thousand|mn|mil|million|m|bn|billion|b)?\b/g)]
    .map(match => ({amount: Number(match[1]), unit: match[2]}))
    .filter(part => Number.isFinite(part.amount));
  if (!parts.length) return {};
  const lastUnit = [...parts].reverse().find(part => part.unit)?.unit;
  const values = parts.slice(0, 2).map(part => part.amount * (UNIT[part.unit ?? lastUnit ?? ""] ?? 1));
  const inRange = values.filter(amount => amount >= BUDGET_RANGE.min && amount <= BUDGET_RANGE.max);
  if (!inRange.length) return {};
  const min = Math.min(...inRange);
  const max = Math.max(...inRange);
  if (/\b(up to|max(imum)?|under|below|less than)\b/.test(text) && inRange.length === 1) return {max};
  if (/\b(at least|min(imum)?|over|above|more than|from)\b/.test(text) && inRange.length === 1) return {min};
  return {min, max};
}

const numberOrUndefined = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\s*\d+(\.\d+)?\s*$/.test(value)) return Number(value);
  return undefined;
};

/**
 * Raw post-call analysis fields (docs/RETELL_SETUP.md) to validated requirements.
 * Each field is checked on its own, so one bad answer never discards the rest.
 */
export function requirementsFromAnalysis(data: Record<string, unknown>): Requirements {
  const result: Record<string, unknown> = {};
  const put = (key: keyof Requirements, value: unknown) => {
    if (value === undefined) return;
    const parsed = requirementShape[key].safeParse(value);
    if (parsed.success && parsed.data !== undefined) result[key] = parsed.data;
  };
  put("transactionType", normalizeTransactionType(data.transaction_type));
  put("preferredLocation", clean(data.preferred_location));
  put("propertyType", normalizePropertyType(data.property_type));
  put("bedroomPreference", normalizeBedrooms(data.bedrooms));
  const spoken = parseBudget(data.budget_text);
  const min = numberOrUndefined(data.budget_min) ?? spoken.min;
  const max = numberOrUndefined(data.budget_max) ?? spoken.max;
  put("budgetMin", min);
  put("budgetMax", max);
  if (typeof result.budgetMin === "number" && typeof result.budgetMax === "number" && result.budgetMin > result.budgetMax) {
    delete result.budgetMin;
    delete result.budgetMax;
  }
  const purpose = clean(data.purpose, 20)?.toUpperCase();
  put("purpose", purpose && /INVEST/.test(purpose) ? "INVEST" : purpose && /LIVE|OWN USE|END USER|HOME/.test(purpose) ? "LIVE" : undefined);
  put("timeline", clean(data.timeline, 120));
  const financing = clean(data.financing, 20)?.toUpperCase();
  put("financing", financing && /MORTGAGE|LOAN|FINANC/.test(financing) ? "MORTGAGE" : financing && /CASH/.test(financing) ? "CASH" : undefined);
  // "2 BHK" misheard as "two PSK" is bedrooms, never a project (2026-12-21 test call).
  const project = clean(data.project_mentioned);
  if (project && BEDROOM_WORD.test(project)) {
    if (result.bedroomPreference === undefined) put("bedroomPreference", normalizeBedrooms(project));
  } else put("projectMentioned", project);
  return requirementsSchema.parse(result);
}

const TRANSACTION_WORDS: Record<RequirementTransactionType, string> = {BUY: "Buy", RENT: "Rent", INVEST: "Invest"};
const aed = (value: number) => value >= 1_000_000 ? `${Number((value / 1_000_000).toFixed(2))}M` : value >= 1_000 ? `${Number((value / 1_000).toFixed(1))}K` : String(value);

/** What the client said, in one short line for a notification: "Buy · Dubai Marina · 2 bedrooms · Apartment · AED 2M-2.5M". */
export function describeRequirements(requirements: Requirements): string {
  const parts: string[] = [];
  if (requirements.transactionType) parts.push(TRANSACTION_WORDS[requirements.transactionType]);
  if (requirements.preferredLocation) parts.push(requirements.preferredLocation);
  const bedrooms = requirements.bedroomPreference;
  if (bedrooms) parts.push(bedrooms === "Studio" ? "Studio" : `${bedrooms} ${bedrooms === "1" ? "bedroom" : "bedrooms"}`);
  if (requirements.propertyType) parts.push(requirements.propertyType.charAt(0) + requirements.propertyType.slice(1).toLowerCase());
  const {budgetMin: min, budgetMax: max} = requirements;
  if (min !== undefined || max !== undefined) parts.push(min !== undefined && max !== undefined && min !== max ? `AED ${aed(min)}-${aed(max)}`
    : min !== undefined && max !== undefined ? `AED ${aed(min)}` : min !== undefined ? `AED ${aed(min)}+` : `Up to AED ${aed(max!)}`);
  if (requirements.timeline) parts.push(`Timeline: ${requirements.timeline}`);
  if (requirements.financing) parts.push(requirements.financing === "CASH" ? "Cash" : "Mortgage");
  if (requirements.projectMentioned) parts.push(`Project: ${requirements.projectMentioned}`);
  return parts.join(" · ");
}

/** "BHK" and how speech recognition mishears it ("PSK", "BSK", "PHK", "B H K"). */
const BEDROOM_WORD = /\b(?:[bp]\.?\s?[hs]\.?\s?k|b\.?\s?k|bhks?|psks?|bsks?|bedroom hall kitchen)\b/i;

export const REQUIREMENT_FIELD_LABELS = {
  transactionType: "Buy, rent or invest", preferredLocation: "Preferred location", propertyType: "Property type",
  bedroomPreference: "Bedrooms", budgetMin: "Budget from", budgetMax: "Budget up to",
} as const;
export type LeadRequirementField = keyof typeof REQUIREMENT_FIELD_LABELS;
export const LEAD_REQUIREMENT_FIELDS = Object.keys(REQUIREMENT_FIELD_LABELS) as LeadRequirementField[];

export interface LeadRequirementValues {
  transactionType: string | null;
  preferredLocation: string | null;
  propertyType: string | null;
  bedroomPreference: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
}

export interface RequirementPlan {
  /** Lead fields to set (each was empty). */
  fill: Partial<LeadRequirementValues>;
  /** Answers that differ from what the lead already has. */
  suggestions: Array<{field: LeadRequirementField; currentValue: string | null; suggestedValue: string}>;
  /** Answers with no lead field, kept in the timeline note. */
  extras: Array<[label: string, value: string]>;
}

const same = (a: unknown, b: unknown) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/**
 * What to write for captured requirements. Never overwrites: a field with a value is
 * left alone, and a different answer becomes a suggestion. transactionType always has
 * a value (it defaults to BUY), so a different answer is always a suggestion. The budget
 * is filled only as a consistent pair (min never above max).
 */
export function planRequirementWrites(lead: LeadRequirementValues, captured: Requirements): RequirementPlan {
  const plan: RequirementPlan = {fill: {}, suggestions: [], extras: []};
  const textFields = ["preferredLocation", "propertyType", "bedroomPreference"] as const;
  for (const field of textFields) {
    const value = captured[field];
    if (value === undefined) continue;
    if (lead[field] === null || lead[field] === "") plan.fill[field] = value;
    else if (!same(lead[field], value)) plan.suggestions.push({field, currentValue: lead[field], suggestedValue: value});
  }
  if (captured.transactionType && !same(lead.transactionType, captured.transactionType)) {
    plan.suggestions.push({field: "transactionType", currentValue: lead.transactionType, suggestedValue: captured.transactionType});
  }
  const min = captured.budgetMin;
  const max = captured.budgetMax;
  const nextMin = lead.budgetMin ?? min ?? null;
  const nextMax = lead.budgetMax ?? max ?? null;
  const consistent = nextMin === null || nextMax === null || nextMin <= nextMax;
  for (const [field, value] of [["budgetMin", min], ["budgetMax", max]] as const) {
    if (value === undefined) continue;
    if (lead[field] === null && consistent) plan.fill[field] = value;
    else if (lead[field] === null || lead[field] !== value) plan.suggestions.push({field, currentValue: lead[field] === null ? null : String(lead[field]), suggestedValue: String(value)});
  }
  plan.extras = [
    ["Purpose", captured.purpose === "INVEST" ? "Investment" : captured.purpose === "LIVE" ? "To live in" : undefined],
    ["Timeline", captured.timeline],
    ["Financing", captured.financing === "CASH" ? "Cash" : captured.financing === "MORTGAGE" ? "Mortgage" : undefined],
    ["Project or listing mentioned", captured.projectMentioned],
  ].filter((entry): entry is [string, string] => typeof entry[1] === "string");
  return plan;
}

/** A suggestion's stored text back to the value the lead field takes (null when it no longer validates). */
export function suggestionValue(field: LeadRequirementField, value: string): string | number | null {
  if (field === "budgetMin" || field === "budgetMax") {
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= BUDGET_RANGE.min && amount <= BUDGET_RANGE.max ? amount : null;
  }
  if (field === "transactionType") return (TRANSACTION_TYPES as readonly string[]).includes(value) ? value : null;
  if (field === "propertyType") return normalizePropertyType(value) ?? null;
  const max = field === "bedroomPreference" ? 40 : 160;
  const text = value.trim();
  return text && text.length <= max ? text : null;
}
