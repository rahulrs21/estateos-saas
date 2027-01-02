import { z } from "zod";

import { FEE_PAYER_LABELS, FEE_PAYERS, FEE_STATUSES, SHARE_STATUSES } from "../deals/commission";
import { CHECKLIST_STATE_LABELS, DOCUMENT_LABELS } from "../deals/documents";
import { DEAL_DUES, type DealDue } from "../deals/insights";
import {
  DEAL_LOST_LABELS, DEAL_LOST_REASONS, DEAL_PARTY_ROLES, DEAL_STAGE_LABELS, DEAL_STAGES, DEAL_STATUSES, DEAL_TYPES, describeEvent, formatPrice, lastStage, MAX_PARTIES, openStages, priceInput, STAGES_BY_TYPE,
  type DealLostReason, type DealPartyRole, type DealStage, type DealStatus, type DealType,
} from "../deals/model";
import type { DealCard, DealFile, DealPageData, DealsPageData, LeadDealsData } from "../deals/types";
import { checklistMarkSchema, createDealSchema, dealPartySchema, deleteDocumentSchema, documentDetailsSchema, updateDealSchema } from "../deals/validation";

/**
 * Deals on the phone (docs/DEALS_PLAN.md). Reading goes through /api/mobile/deals..., which use the
 * web's own readers; every change goes to the web's endpoints (/api/deals...), which check the
 * member, the version and each rule again. Amounts are fils. Nothing here moves money.
 */

const text = z.string().nullable();
const minor = z.number().int();

export const mobileDealSchema = z.object({
  id: z.string().min(1),
  reference: z.string(),
  type: z.enum(DEAL_TYPES),
  status: z.enum(DEAL_STATUSES),
  stage: z.enum(DEAL_STAGES),
  revision: z.number().int(),
  leadId: z.string(),
  client: z.string(),
  property: z.string(),
  propertyId: text,
  price: minor,
  currency: z.string(),
  expectedCompletion: text,
  agentId: z.string(),
  agent: z.string(),
  winRequested: z.boolean(),
  closedAt: text,
});
export type MobileDeal = z.infer<typeof mobileDealSchema>;
const member = z.object({ id: z.string(), name: z.string() });

/** GET /api/mobile/deals. */
export const mobileDealListSchema = z.object({ companyId: z.string(), deals: z.array(mobileDealSchema), total: z.number().int(), page: z.number().int().positive(), hasMore: z.boolean() });
export type MobileDealList = z.infer<typeof mobileDealListSchema>;
/** GET /api/mobile/inventory/properties/[propertyId]/deals. */
export const mobilePropertyDealsSchema = z.object({ companyId: z.string(), deals: z.array(mobileDealSchema) });

const propertyChoice = z.object({ id: z.string(), label: z.string(), detail: z.string(), price: minor.nullable() });
export type DealPropertyChoice = z.infer<typeof propertyChoice>;
/** GET /api/deals/properties?search=: inventory this member may put on a deal. */
export const dealPropertyChoicesSchema = z.object({ properties: z.array(propertyChoice) });

/** GET /api/mobile/leads/[leadId]/deals: the lead's deals, and what a new one starts with. */
export const mobileLeadDealsSchema = z.object({
  companyId: z.string(),
  administers: z.boolean(),
  members: z.array(member),
  leadId: z.string(),
  leadName: z.string(),
  leadStatus: z.string(),
  /** Why a deal cannot be created from this lead, or null when it can. */
  blocked: text,
  suggestion: z.object({ type: z.enum(DEAL_TYPES), price: minor.nullable(), agentId: z.string(), property: propertyChoice.nullable() }),
  deals: z.array(mobileDealSchema),
});
export type MobileLeadDeals = z.infer<typeof mobileLeadDealsSchema>;

const share = z.object({ id: z.string(), amount: minor, status: z.enum(SHARE_STATUSES) });
const fee = z.object({
  id: z.string(), payer: z.enum(FEE_PAYERS), amount: minor, vat: minor, partner: minor, partnerName: text, agents: minor, agency: minor, status: z.enum(FEE_STATUSES),
  shares: z.array(share.extend({ name: z.string() })),
});
export type MobileFee = z.infer<typeof fee>;

const dealFile = z.object({
  id: z.string(), title: z.string(), name: z.string(), contentType: z.string(), size: minor,
  /** A passport or Emirates ID: every opening of it is recorded. */
  identity: z.boolean(),
  uploadedBy: z.string(), uploadedAt: z.string(), canRemove: z.boolean(),
});
export type MobileDealFile = z.infer<typeof dealFile>;
const dealPaper = z.object({
  item: z.string(), name: z.string(), stage: z.enum(DEAL_STAGES).nullable(), state: z.enum(["RECEIVED", "NOT_NEEDED", "MISSING", "OPTIONAL"]), reason: text, markedBy: text, files: z.array(dealFile),
});
export type MobileDealPaper = z.infer<typeof dealPaper>;

/** GET /api/mobile/deals/[dealId]. History and papers arrive in words, so a new kind never breaks an installed app. */
export const mobileDealDetailSchema = z.object({
  companyId: z.string(),
  administers: z.boolean(),
  members: z.array(member),
  deal: mobileDealSchema.extend({
    propertyText: text, propertyNote: z.string(), deposit: minor.nullable(), notes: text, lostReason: text, winRequestedBy: text, createdAt: z.string(), createdBy: z.string(),
    /** False for a member who sees the deal only because they have a share in it. */
    canEdit: z.boolean(),
    lead: z.object({ phone: text, email: text, canOpen: z.boolean(), canLose: z.boolean() }),
    parties: z.array(z.object({ id: z.string(), role: z.enum(DEAL_PARTY_ROLES), name: z.string(), company: text, phone: text, email: text })),
  }),
  events: z.array(z.object({ id: z.string(), title: z.string(), detail: text, note: text, createdAt: z.string(), actor: z.string() })),
  /** Owners and administrators get the fees; anyone else only their own share. */
  commission: z.discriminatedUnion("view", [z.object({ view: z.literal("ALL"), fees: z.array(fee) }), z.object({ view: z.literal("OWN"), shares: z.array(share) })]),
  /** Files only for who may open them (`canOpen`); a colleague with a share sees the checklist. `unfinished`: for administrators. */
  documents: z.object({ canOpen: z.boolean(), items: z.array(dealPaper), others: z.array(dealFile), removed: z.array(dealFile), unfinished: z.array(dealFile) }),
});
export type MobileDealDetail = z.infer<typeof mobileDealDetailSchema>;
export type MobileDealDocuments = MobileDealDetail["documents"];

/* ---- What the server sends ------------------------------------------------------------------------------------- */

const cards = (deals: DealCard[]) => deals.map(deal => mobileDealSchema.parse(deal));

export const toMobileDealList = (data: DealsPageData): MobileDealList => ({
  companyId: data.organizationId, deals: cards(data.deals), total: data.total, page: data.page, hasMore: data.page * data.pageSize < data.total,
});

export const toMobileLeadDeals = ({ organizationId, ...data }: LeadDealsData): MobileLeadDeals => mobileLeadDealsSchema.parse({ companyId: organizationId, ...data });
export const toMobilePropertyDeals = (companyId: string, deals: DealCard[]) => ({ companyId, deals: cards(deals) });

/** What the deal means for its property, in the web's words. */
export function propertyNote(deal: { propertyId: string | null; propertyHeld: boolean; status: DealStatus }, status: string) {
  if (!deal.propertyId) return "Typed in, so nothing in your inventory changes.";
  return deal.status !== "OPEN" ? `${status}.` : deal.propertyHeld ? `${status}, held by this deal.` : `${status}. It is reserved when the deal leaves Offer.`;
}

const toMobileFile = ({ item, label, ...file }: DealFile): MobileDealFile => ({ ...file, title: label ?? DOCUMENT_LABELS[item] });

/** `statusLabel` names the property's status. Files and contact details beyond the web's own answer are never added. */
export function toMobileDealDetail({ organizationId, administers, members, deal, commission, documents }: DealPageData, statusLabel: (status: string) => string): MobileDealDetail {
  return mobileDealDetailSchema.parse({
    companyId: organizationId, administers, members,
    deal: { ...deal, propertyNote: propertyNote(deal, statusLabel(deal.propertyStatus ?? "")), lostReason: deal.lostReason ? DEAL_LOST_LABELS[deal.lostReason] : null },
    events: deal.events.map(event => ({ id: event.id, ...describeEvent(event), note: event.note, createdAt: event.createdAt, actor: event.actor })),
    commission,
    documents: {
      canOpen: documents.canOpen, items: documents.items.map(row => ({ ...row, name: DOCUMENT_LABELS[row.item], files: row.files.map(toMobileFile) })),
      others: documents.others.map(toMobileFile), removed: documents.removed.map(toMobileFile), unfinished: documents.unfinished.map(toMobileFile),
    },
  });
}

/* ---- The list -------------------------------------------------------------------------------------------------- */

export interface DealListFilters { status: DealStatus | ""; type: DealType | ""; due: DealDue | ""; search: string }
export const NO_DEAL_FILTERS: DealListFilters = { status: "OPEN", type: "", due: "", search: "" };
export { DEAL_DUES, type DealDue };

/** "Ready property sale · AED 2,000,000", and "a year" after a rent. */
export const dealAmount = (deal: Pick<MobileDeal, "type" | "price" | "currency">) => `${formatPrice(deal.price, deal.currency)}${deal.type === "RENTAL" ? " a year" : ""}`;
export const dealPriceLabel = (type: DealType) => (type === "RENTAL" ? "Yearly rent" : "Price");
export const feePayerLabel = (payer: MobileFee["payer"]) => `Paid by the ${FEE_PAYER_LABELS[payer].toLowerCase()}`;

/* ---- Moves ----------------------------------------------------------------------------------------------------- */

export const DEAL_DECISIONS = ["WIN", "REQUEST", "DECLINE", "LOSE", "REOPEN"] as const;
export type DealDecision = (typeof DEAL_DECISIONS)[number];

type Movable = Pick<MobileDeal, "type" | "stage" | "status" | "winRequested"> & { canEdit: boolean };

/** The stages an open deal can be moved to by this member; the last one is reached by winning it. */
export const dealStageChoices = (deal: Movable): DealStage[] => (deal.status === "OPEN" && deal.canEdit ? openStages(deal.type).filter(stage => stage !== deal.stage) : []);

/** The stage after this one, unless that is the last (then the deal is won, or approval is asked for). */
export function nextDealStage(deal: Movable): DealStage | null {
  const stages = openStages(deal.type);
  return deal.status === "OPEN" && deal.canEdit ? stages[stages.indexOf(deal.stage) + 1] ?? null : null;
}

/** The decisions this member may take now, as the web offers them. */
export function dealDecisions(deal: Movable, administers: boolean): DealDecision[] {
  if (deal.status !== "OPEN") return administers ? ["REOPEN"] : [];
  if (!deal.canEdit) return [];
  const past = deal.stage !== "OFFER";
  return [
    ...(past && administers ? ["WIN" as const] : []),
    ...(past && !administers && !deal.winRequested ? ["REQUEST" as const] : []),
    ...(deal.winRequested && administers ? ["DECLINE" as const] : []),
    "LOSE",
  ];
}

export const DEAL_DECISION_TEXT: Record<DealDecision, { title: string; button: string; done: string }> = {
  WIN: { title: "Mark as Won", button: "Mark Won", done: "Deal won" },
  REQUEST: { title: "Ask for Approval", button: "Ask for Approval", done: "Your owners and administrators were told" },
  DECLINE: { title: "Decline Request", button: "Decline", done: "The agent was told" },
  LOSE: { title: "Deal Fell Through", button: "Close Deal", done: "Deal closed" },
  REOPEN: { title: "Reopen Deal", button: "Reopen", done: "Deal reopened" },
};

/** What the decision changes, said before it is taken. */
export function dealDecisionEffect(deal: Pick<MobileDeal, "reference" | "client" | "type" | "status" | "propertyId" | "agent" | "price" | "currency">, decision: DealDecision): string {
  switch (decision) {
    case "WIN": return `It moves to ${DEAL_STAGE_LABELS[lastStage(deal.type)]} at ${dealAmount(deal)}, and the lead becomes Won.${deal.propertyId ? ` The property becomes ${deal.type === "RENTAL" ? "Rented" : "Sold"}.` : ""}`;
    case "REQUEST": return `An owner or administrator checks ${deal.reference} and marks it won.`;
    case "DECLINE": return `${deal.agent} can carry on with ${deal.reference} and ask again.`;
    case "LOSE": return "If this deal reserved a property, the property becomes Available again.";
    case "REOPEN": return deal.status === "WON" ? "It goes back one stage, and its property becomes Reserved again." : "It starts again at Offer.";
  }
}

/** `acceptMissing`: the member was told which papers are missing and goes on. */
export function dealDecisionRequest(decision: DealDecision, revision: number, form: { reason: DealLostReason | null; note: string; loseLead: boolean; acceptMissing: boolean }):
  { ok: true; path: "move" | "approval"; body: Record<string, unknown> } | { ok: false; message: string } {
  const note = form.note.trim();
  switch (decision) {
    case "WIN": return { ok: true, path: "move", body: { action: "WIN", revision, acceptMissing: form.acceptMissing } };
    case "REQUEST": return { ok: true, path: "approval", body: { action: "REQUEST", revision, acceptMissing: form.acceptMissing } };
    case "DECLINE": return { ok: true, path: "approval", body: { action: "DECLINE", revision, note } };
    case "REOPEN": return { ok: true, path: "move", body: { action: "REOPEN", revision, note } };
    case "LOSE": return form.reason ? { ok: true, path: "move", body: { action: "LOSE", revision, reason: form.reason, loseLead: form.loseLead, note } } : { ok: false, message: "Choose why the deal fell through." };
  }
}
export const LOST_REASON_OPTIONS = DEAL_LOST_REASONS.map(value => ({ value, label: DEAL_LOST_LABELS[value] }));

/* ---- Forms ----------------------------------------------------------------------------------------------------- */

export interface DealFormValues { type: DealType; property: { id: string; label: string } | null; propertyText: string; price: string; deposit: string; completion: string; notes: string; agentId: string }
export type DealFormField = keyof DealFormValues;

export const newDealValues = ({ suggestion }: MobileLeadDeals): DealFormValues => ({
  type: suggestion.type, property: suggestion.property && { id: suggestion.property.id, label: suggestion.property.label }, propertyText: "", price: suggestion.price ? priceInput(suggestion.price) : "",
  deposit: "", completion: "", notes: "", agentId: suggestion.agentId,
});
export const dealValues = (deal: MobileDealDetail["deal"]): DealFormValues => ({
  type: deal.type, property: deal.propertyId ? { id: deal.propertyId, label: deal.property } : null, propertyText: deal.propertyText ?? "", price: priceInput(deal.price),
  deposit: deal.deposit === null ? "" : priceInput(deal.deposit), completion: deal.expectedCompletion ?? "", notes: deal.notes ?? "", agentId: deal.agentId,
});
/** After Offer the property is reserved, so it and the kind of deal stay as they are. */
export const dealTermsLocked = (deal: Pick<MobileDeal, "stage">) => deal.stage !== "OFFER";

const FORM_FIELDS: Record<string, string> = { propertyId: "property", expectedCompletion: "completion", responsibleMembershipId: "agentId" };
type Checked<F extends string> = { ok: true; body: Record<string, unknown> } | { ok: false; message: string; fieldErrors: Partial<Record<F, string>> };
function checked<F extends string>(schema: z.ZodType, body: Record<string, unknown>): Checked<F> {
  const result = schema.safeParse(body);
  // The server reads what was typed itself, so that is what is sent.
  if (result.success) return { ok: true, body };
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) { const field = String(issue.path[0] ?? ""); fieldErrors[FORM_FIELDS[field] ?? field] ??= field === "expectedCompletion" ? "Type the date as year-month-day, such as 2027-03-31." : issue.message; }
  return { ok: false, message: Object.keys(fieldErrors).length === 1 ? Object.values(fieldErrors)[0]! : "Check the highlighted fields and try again.", fieldErrors: fieldErrors as Partial<Record<F, string>> };
}
const terms = (values: DealFormValues) => ({
  type: values.type, propertyId: values.property?.id ?? null, propertyText: values.property ? null : values.propertyText, price: values.price.trim(), deposit: values.deposit.trim(), expectedCompletion: values.completion.trim(), notes: values.notes,
});
export const newDealBody = (values: DealFormValues, lead: Pick<MobileLeadDeals, "leadId" | "administers">) =>
  checked<DealFormField>(createDealSchema, { ...terms(values), leadId: lead.leadId, responsibleMembershipId: lead.administers ? values.agentId || null : null });
export const dealTermsBody = (values: DealFormValues, revision: number) => checked<DealFormField>(updateDealSchema, { ...terms(values), revision });

export interface DealPersonValues { role: DealPartyRole; name: string; company: string; phone: string; email: string }
export const newDealPerson = (type: DealType): DealPersonValues => ({ role: type === "RENTAL" ? "LANDLORD" : type === "OFF_PLAN_SALE" ? "DEVELOPER" : "SELLER", name: "", company: "", phone: "", email: "" });
export const dealPersonBody = (values: DealPersonValues) => checked<keyof DealPersonValues>(dealPartySchema, { ...values, email: values.email.trim() });
export const canAddDealPerson = (deal: MobileDealDetail["deal"]) => deal.canEdit && deal.parties.length < MAX_PARTIES;
export const DEAL_NOTE_MAX = 1000;

/* ---- Documents ------------------------------------------------------------------------------------------------- */

/** How many papers are in, and which are missing for the deal to stand where it is now. */
export function dealPapersProgress({ items }: MobileDealDocuments, deal: Pick<MobileDeal, "type" | "stage">) {
  const counted = items.filter(row => row.stage !== null && row.state !== "NOT_NEEDED");
  const stages = STAGES_BY_TYPE[deal.type], reach = stages.indexOf(deal.stage);
  return {
    received: counted.filter(row => row.state === "RECEIVED").length, needed: counted.length,
    missing: counted.filter(row => row.state === "MISSING" && stages.indexOf(row.stage!) <= reach).map(row => row.name),
  };
}
/** The checklist by the stage each paper is needed at, then those only a company client needs. */
export const dealPaperGroups = ({ items }: MobileDealDocuments) => [...new Set(items.map(row => row.stage))].map(stage => ({
  key: stage ?? "COMPANY", title: stage ? DEAL_STAGE_LABELS[stage] : "When a Client Is a Company", items: items.filter(row => row.stage === stage),
}));
export const dealPaperState = (row: Pick<MobileDealPaper, "state" | "reason" | "markedBy">) =>
  `${CHECKLIST_STATE_LABELS[row.state]}${row.reason ? `: ${row.reason}${row.markedBy ? ` (${row.markedBy})` : ""}` : ""}`;
export const isDealPhoto = (file: Pick<MobileDealFile, "contentType">) => file.contentType.startsWith("image/");

export const PAPER_NAME_MAX = 120;
/** "Not needed" and deleting for good both ask why. */
export const paperNotNeededBody = (item: string, reason: string) => checked<"reason">(checklistMarkSchema, { needed: false, item, reason: reason.trim() });
export const deletePaperBody = (reason: string) => checked<"reason">(deleteDocumentSchema, { reason: reason.trim() });
/** What a file is, sent in the upload's headers. A paper of the checklist needs no name; any other does. */
export const paperDetails = (item: string, label = "", identity = false) => checked<"label">(documentDetailsSchema, { item, label: label.trim(), identity });
