import { z } from "zod";
import { DEAL_LOST_REASONS, DEAL_PARTY_ROLES, DEAL_STAGES, DEAL_TYPES, parsePrice } from "./model";

const optionalText = (max: number, message: string) => z.string().trim().max(max, message).nullish().transform(value => value || null);
const id = z.string().uuid("Choose a valid record.").transform(value => value.toLowerCase());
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
export const moveDealSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("STAGE"), revision, stage: z.enum(DEAL_STAGES) }),
  z.strictObject({ action: z.literal("WIN"), revision }),
  z.strictObject({ action: z.literal("LOSE"), revision, reason: z.enum(DEAL_LOST_REASONS, { message: "Choose why the deal fell through." }), loseLead: z.boolean(), note: optionalText(1000, "Keep the note under 1,000 characters.") }),
  z.strictObject({ action: z.literal("REOPEN"), revision, note: optionalText(1000, "Keep the note under 1,000 characters.") }),
]);
export const approvalSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("REQUEST"), revision }),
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
