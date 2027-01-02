import { z } from "zod";
import { FEE_PAYERS, FEE_STATUSES, feeProblem, MAX_SHARES, parseFeeAmount, parsePercent } from "./commission";
import { DOCUMENT_ITEMS } from "./document-items";
import { canonicalUuid } from "../organizations/server/identifiers";
import { DEAL_LOST_REASONS, DEAL_PARTY_ROLES, DEAL_STAGES, DEAL_TYPES, parsePrice } from "./model";

const optionalText = (max: number, message: string) => z.string().trim().max(max, message).nullish().transform(value => value || null);
/** The database gives IDs without dashes, so a link may hold either form. */
const id = z.string().max(40).transform(canonicalUuid).pipe(z.uuid("Choose a valid record."));
const revision = z.number().int().min(1).max(1_000_000_000);
const price = z.union([z.string(), z.number()]).transform((value, context) => {
  const minor = parsePrice(String(value));
  if (minor === null || minor === 0) { context.addIssue({ code: "custom", message: "Enter a price above zero, for example 2,000,000." }); return z.NEVER; }
  return minor;
});
const deposit = z.union([z.string(), z.number()]).nullish().transform((value, context) => {
  if (value === null || value === undefined || value === "") return null;
  const minor = parsePrice(String(value));
  if (minor === null) { context.addIssue({ code: "custom", message: "Enter the deposit as an amount, for example 200,000." }); return z.NEVER; }
  return minor;
});
const day = z.union([z.literal(""), z.iso.date("Choose a valid date.")]).nullish().transform(value => value || null);

const terms = {
  type: z.enum(DEAL_TYPES, { message: "Choose the kind of deal." }),
  propertyId: z.union([z.literal(""), id]).nullish().transform(value => value || null),
  propertyText: optionalText(200, "Keep the property under 200 characters."),
  price, deposit,
  expectedCompletion: day,
  notes: optionalText(4000, "Keep the notes under 4,000 characters."),
};
type Terms = { propertyId: string | null; propertyText: string | null; price: number; deposit: number | null };
/** Lets a rule about two fields run once those fields are fine, even when another field is not: people see every problem at once. */
const onlyNeeds = (...fields: string[]) => (payload: { value: unknown; issues: readonly { path?: PropertyKey[] }[] }) =>
  typeof payload.value === "object" && payload.value !== null && payload.issues.every(issue => Boolean(issue.path?.length) && !fields.includes(String(issue.path?.[0])));
const hasProperty = (value: Terms) => Boolean(value.propertyId || value.propertyText);
const PROPERTY = { path: ["propertyText"], message: "Choose a property, or type it in.", when: onlyNeeds("propertyId", "propertyText") };
const depositFits = (value: Terms) => value.deposit === null || value.deposit <= value.price;
const DEPOSIT = { path: ["deposit"], message: "The deposit cannot be more than the price.", when: onlyNeeds("deposit", "price") };
/** A property from inventory replaces the typed one: a deal has one property, not two. */
const oneProperty = <T extends Terms>(value: T): T => value.propertyId ? { ...value, propertyText: null } : value;

export const createDealSchema = z.strictObject({ leadId: id, responsibleMembershipId: id.nullish().transform(value => value ?? null), ...terms }).refine(hasProperty, PROPERTY).refine(depositFits, DEPOSIT).transform(oneProperty);
export const updateDealSchema = z.strictObject({ revision, ...terms }).refine(hasProperty, PROPERTY).refine(depositFits, DEPOSIT).transform(oneProperty);
/** The person was told which documents are missing and goes on anyway (documents.ts). */
const acceptMissing = z.boolean().default(false);
export const moveDealSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("STAGE"), revision, stage: z.enum(DEAL_STAGES), acceptMissing }),
  z.strictObject({ action: z.literal("WIN"), revision, acceptMissing }),
  z.strictObject({ action: z.literal("LOSE"), revision, reason: z.enum(DEAL_LOST_REASONS, { message: "Choose why the deal fell through." }), loseLead: z.boolean(), note: optionalText(1000, "Keep the note under 1,000 characters.") }),
  z.strictObject({ action: z.literal("REOPEN"), revision, note: optionalText(1000, "Keep the note under 1,000 characters.") }),
]);
export const approvalSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("REQUEST"), revision, acceptMissing }),
  z.strictObject({ action: z.literal("DECLINE"), revision, note: optionalText(1000, "Keep the reason under 1,000 characters.") }),
]);
export const dealAgentSchema = z.strictObject({ revision, membershipId: id });
export const dealPartySchema = z.strictObject({
  role: z.enum(DEAL_PARTY_ROLES, { message: "Choose what this person is in the deal." }),
  name: z.string().trim().min(2, "Enter a name.").max(160, "Keep the name under 160 characters."),
  company: optionalText(160, "Keep the company under 160 characters."),
  phone: optionalText(32, "Keep the phone number under 32 characters."),
  email: z.union([z.literal(""), z.email("Enter a valid email address.").max(254)]).nullish().transform(value => value || null),
});
export const dealNoteSchema = z.strictObject({ note: z.string().trim().min(1, "Write a note.").max(1000, "Keep the note under 1,000 characters.") });
export const dealIdSchema = id;

// --- Documents (D3) -------------------------------------------------------------------------------------------------
const documentItem = z.enum(DOCUMENT_ITEMS, { message: "Choose which document this is." });
export const documentDetailsSchema = z.strictObject({ item: documentItem, label: optionalText(120, "Keep the document's name under 120 characters."), identity: z.boolean() })
  .refine(value => value.item !== "OTHER" || value.label, { path: ["label"], message: "Enter what this document is." });
export const deleteDocumentSchema = z.strictObject({ reason: z.string().trim().min(3, "Enter why this document is deleted.").max(500, "Keep the reason under 500 characters.") });
export const checklistMarkSchema = z.discriminatedUnion("needed", [
  z.strictObject({ needed: z.literal(true), item: documentItem }),
  z.strictObject({ needed: z.literal(false), item: documentItem, reason: z.string().trim().min(3, "Enter why it is not needed.").max(300, "Keep the reason under 300 characters.") }),
]);

// --- Commission (D2) ------------------------------------------------------------------------------------------------
const percent = (message: string) => z.union([z.string(), z.number()]).transform((value, context) => {
  const bps = parsePercent(value);
  if (bps === null) { context.addIssue({ code: "custom", message }); return z.NEVER; }
  return bps;
});
const reason = optionalText(500, "Keep the reason under 500 characters.");
const fee = {
  payer: z.enum(FEE_PAYERS, { message: "Choose who pays the fee." }),
  basis: z.enum(["PERCENT", "AMOUNT"], { message: "Choose a percentage or a fixed amount." }),
  value: z.union([z.string(), z.number()]).transform(String),
  partnerName: optionalText(160, "Keep the partner's name under 160 characters."),
  partnerPercent: z.union([z.literal(""), percent("Enter the partner's share as a percentage from 0 to 100, for example 25.")]).nullish().transform(value => value || 0),
  shares: z.array(z.strictObject({ membershipId: id, percent: percent("Enter each agent's share as a percentage from 0 to 100, for example 50.") })).max(MAX_SHARES, `A fee can be shared between at most ${MAX_SHARES} agents.`).default([]),
};
/** Reads the fee the way the rules take it. The amounts are never taken from the browser: the server works them out. */
const feeTerms = <T extends { basis: string; value: string; partnerName: string | null; partnerPercent: number; shares: { membershipId: string; percent: number }[] }>(input: T, context: z.RefinementCtx) => {
  const { basis, value, partnerPercent, shares, ...rest } = input, percentage = basis === "PERCENT";
  const rateBps = percentage ? parsePercent(value) : null, fixedMinor = percentage ? null : parseFeeAmount(value);
  const wrong = (path: string, message: string) => { context.addIssue({ code: "custom", path: [path], message }); return z.NEVER; };
  if (percentage && !rateBps) return wrong("value", "Enter the fee as a percentage above 0, for example 2.");
  if (!percentage && !fixedMinor) return wrong("value", "Enter the fee as an amount above zero, for example 5,000.");
  if (partnerPercent > 0 && !rest.partnerName) return wrong("partnerName", "Enter the partner broker's name.");
  const terms = { rateBps, fixedMinor, partnerBps: partnerPercent, shares: shares.map(share => ({ membershipId: share.membershipId, bps: share.percent })) };
  const problem = feeProblem({ ...terms, vatBps: 0 });
  return problem ? wrong("shares", problem) : { ...rest, partnerName: partnerPercent > 0 ? rest.partnerName : null, terms };
};
export const createFeeSchema = z.strictObject(fee).transform(feeTerms);
export const updateFeeSchema = z.strictObject({ revision, reason, ...fee }).transform(feeTerms);
export const removeFeeSchema = z.strictObject({ revision });
export const feeStatusSchema = z.strictObject({ revision, status: z.enum(FEE_STATUSES), date: day, invoiceReference: optionalText(80, "Keep the invoice number under 80 characters."), reason });
export const shareStatusSchema = z.strictObject({ revision, status: z.enum(["DUE", "PAID"]), date: day, reason });
export const commissionSettingsSchema = z.strictObject({ vatRegistered: z.boolean() });
export const agentCommissionSchema = z.strictObject({ membershipId: id, percent: z.union([z.literal(""), percent("Enter a percentage from 0 to 100, for example 50.")]).nullable().transform(value => value === "" ? null : value) });
export const financeFiltersSchema = z.object({ agent: id.catch(""), from: z.iso.date().catch(""), to: z.iso.date().catch("") });
