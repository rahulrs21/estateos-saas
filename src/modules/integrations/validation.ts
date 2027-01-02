import { z } from "zod";
import { DEAL_STATUSES, DEAL_TYPES } from "../deals/model";
import { validBudget } from "../leads/crm-validation";
import { normalizeEmail, normalizePhone } from "../leads/normalization";
import { leadStatuses } from "../leads/types";
import { canonicalUuid } from "../organizations/server/identifiers";
import { API_SCOPES, KEY_EXPIRY_DAYS, WEBHOOK_EVENTS } from "./model";
import { decodeCursor } from "./present";

/* Input rules of the integrations settings and the public API (docs/PUBLIC_API.md). */

const uniqueList = <T extends string>(values: readonly [T, ...T[]], empty: string) => z.array(z.enum(values)).min(1, empty).max(values.length).refine(list => new Set(list).size === list.length, "Choose each option once.");
export const createKeySchema = z.strictObject({
  name: z.string().trim().min(2, "Enter a name of at least two characters.").max(60),
  scopes: uniqueList(API_SCOPES, "Choose at least one permission."),
  expiresInDays: z.union([z.literal(KEY_EXPIRY_DAYS[0]), z.literal(KEY_EXPIRY_DAYS[1]), z.literal(KEY_EXPIRY_DAYS[2])]).nullable(),
});
export const createWebhookSchema = z.strictObject({
  name: z.string().trim().min(2, "Enter a name of at least two characters.").max(80),
  url: z.string().trim().min(1, "Enter the address.").max(2000),
  events: uniqueList(WEBHOOK_EVENTS, "Choose at least one event."),
});
export const webhookStatusSchema = z.strictObject({ on: z.boolean() });

/** Recording a consent needs how the person gave it: without that it could not be shown to be real. */
export const marketingConsentSchema = z.strictObject({
  given: z.boolean(),
  email: z.string().transform(normalizeEmail).pipe(z.email("This contact has no valid email address.").max(254)),
  note: z.string().trim().max(300, "Use at most 300 characters.").nullable(),
}).refine(value => !value.given || (value.note ?? "").length >= 3, { message: "Say how the person agreed.", path: ["note"] });
export const audienceSchema = z.strictObject({ audienceId: z.string().regex(/^[A-Za-z0-9]{4,40}$/, "Choose an audience.") });

// ---------------------------------------------------------------- Public API

/** Other apps send "" for an empty field: it means "not given". */
const given = <T extends z.ZodType>(schema: T) => z.preprocess(value => typeof value === "string" && value.trim() === "" ? undefined : value === null ? undefined : value, schema.optional());
const text = (max: number) => given(z.string().trim().max(max));
const amount = given(z.coerce.number("Enter a number.").min(0).max(1_000_000_000_000));
export const createApiLeadSchema = z.strictObject({
  fullName: z.string("Enter the person's name.").trim().min(2, "Enter at least two characters.").max(160),
  email: given(z.string().transform(normalizeEmail).pipe(z.email("Enter a valid email address.").max(254))),
  phone: given(z.string().trim().min(6, "Enter a valid phone number.").max(32).regex(/^\+?[0-9 ()-]+$/, "Enter a valid phone number.")),
  source: text(120), note: text(4000), propertyInterest: text(500), preferredLocation: text(160), propertyType: text(80), bedrooms: text(40),
  transactionType: given(z.string().trim().toUpperCase().pipe(z.enum(["BUY", "RENT", "INVEST"], "Use BUY, RENT or INVEST."))),
  budgetMin: amount, budgetMax: amount,
  utmSource: text(200), utmMedium: text(200), utmCampaign: text(200), utmContent: text(200), utmTerm: text(200),
}).refine(value => Boolean(value.email || value.phone), "Send an email address or a phone number.")
  .refine(validBudget, "budgetMax must be at least budgetMin.");
export type CreateApiLead = z.infer<typeof createApiLeadSchema>;

export const apiNoteSchema = z.strictObject({ note: z.string("Enter the note.").trim().min(1, "Enter the note.").max(4000) });
export const apiWebhookSchema = z.strictObject({ url: z.string("Enter the address.").trim().min(1).max(2000), event: z.enum(WEBHOOK_EVENTS, "Use one of the documented events."), name: text(80) });
export const apiIdSchema = z.string().transform(canonicalUuid).pipe(z.uuid());
export const idempotencyKeySchema = z.string().trim().regex(/^[\x21-\x7e]{1,200}$/, "Idempotency-Key must be 1 to 200 visible characters without spaces.");

const cursor = z.string().max(200).transform((value, context) => {
  const decoded = decodeCursor(value);
  if (!decoded) { context.addIssue({ code: "custom", message: "Use nextCursor from the previous page." }); return z.NEVER; }
  return decoded;
});
const paging = { limit: z.coerce.number().int().min(1).max(100).default(25), cursor: cursor.optional() };
const emailFilter = z.string().trim().transform(normalizeEmail).pipe(z.email("Enter a valid email address.").max(254)).optional();
const phoneFilter = z.string().trim().min(6).max(32).transform((value, context) => {
  // A plus sign in a web address arrives as a space unless it is encoded.
  const normalized = normalizePhone(/^\d{8,15}$/.test(value) && !value.startsWith("0") ? `+${value}` : value).normalizedPhone;
  if (!normalized) { context.addIssue({ code: "custom", message: "Enter the phone number with its country code, for example +971501234567." }); return z.NEVER; }
  return normalized;
}).optional();
export const listLeadsSchema = z.strictObject({ ...paging, email: emailFilter, phone: phoneFilter, status: z.enum(leadStatuses).optional() });
export const listContactsSchema = z.strictObject({ ...paging, email: emailFilter, phone: phoneFilter });
export const listListingsSchema = z.strictObject({ ...paging, status: z.string().trim().toUpperCase().regex(/^[A-Z_]{2,40}$/).optional() });

export const listDealsSchema = z.strictObject({ ...paging, status: z.enum(DEAL_STATUSES).optional(), type: z.enum(DEAL_TYPES).optional() });

/** The first problem as one sentence that names its field. */
export function firstProblem(error: z.ZodError) {
  const issue = error.issues[0];
  if (issue.code === "unrecognized_keys") return `Unknown field: ${issue.keys.slice(0, 3).join(", ").slice(0, 120)}.`;
  const field = issue.path.join(".");
  return field ? `${field}: ${issue.message}` : issue.message;
}
