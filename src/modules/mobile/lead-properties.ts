import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";
import { leadPropertyInterestSchema, updateLeadPropertyViewingSchema, viewingConfirmationValues, viewingOutcomeValues } from "../leads/property-validation";
import { formatMinorPrice, INVENTORY_STATUSES, PROPERTY_TYPES, propertyTitle } from "./inventory";

/**
 * A lead's property shortlist and viewings on the phone. Read from the web's own endpoint
 * (GET /api/leads/[leadId]/properties) and saved through the web's own endpoints, with the same
 * schemas, so who may see or change what stays the server's rule: owners, admins and the lead's
 * agent; managers have no inventory access.
 */

const id = z.string().min(1).transform(canonicalUuid);
const text = z.string().nullish().transform(value => value?.trim() || null);

const propertySchema = z.object({
  id,
  propertyReference: z.string(),
  project: z.object({ projectName: z.string() }).nullish().transform(value => value ?? null),
  propertyType: z.enum(PROPERTY_TYPES),
  bedrooms: z.number().nullish().transform(value => value ?? null),
  community: text,
  emirate: text,
  inventoryStatus: z.enum(INVENTORY_STATUSES),
  archivedAt: z.string().nullish(),
});
export type LeadProperty = z.infer<typeof propertySchema>;

export const INTEREST_STATUSES = ["SAVED", "INTERESTED", "NOT_INTERESTED", "REMOVED"] as const;
export type InterestStatus = (typeof INTEREST_STATUSES)[number];
export type ViewingConfirmation = (typeof viewingConfirmationValues)[number];
export type ViewingOutcome = (typeof viewingOutcomeValues)[number];

const shortlistItemSchema = z.object({
  propertyId: id,
  status: z.enum(INTEREST_STATUSES),
  notes: text,
  /** Sent back exactly as received: the server refuses a change based on an older version. */
  updatedAt: z.string(),
  property: propertySchema.extend({ assignedMembershipId: z.string().nullish().transform(value => value ? canonicalUuid(value) : null) }),
});
export type ShortlistItem = z.infer<typeof shortlistItemSchema>;

const leadViewingSchema = z.object({
  id,
  propertyId: id,
  scheduledAt: z.string(),
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]),
  viewingNotes: text,
  customerConfirmation: z.enum(viewingConfirmationValues),
  outcome: z.enum(viewingOutcomeValues).nullish().transform(value => value ?? null),
  updatedAt: z.string(),
  property: propertySchema,
  assignedMembershipId: z.string().nullish().transform(value => value ? canonicalUuid(value) : null),
  assignedMembership: z.object({ email: z.string().nullish(), userProfile: z.object({ displayName: z.string().nullish() }).nullish() }).nullish(),
});
export type LeadViewing = z.infer<typeof leadViewingSchema>;

export const leadPropertiesSchema = z.object({
  organizationId: z.string().min(1),
  /** Removed entries are included: saving the property again must name the version it replaces. */
  shortlist: z.array(shortlistItemSchema),
  viewings: z.array(leadViewingSchema),
  leadAssignedMembershipId: z.string().nullish().transform(value => value ? canonicalUuid(value) : null),
  viewingAssignees: z.array(z.object({ id, role: z.string(), name: z.string() })),
  matches: z.array(z.object({ property: propertySchema, listing: z.object({ askingPriceMinor: z.string(), currency: z.string() }) })),
});
export type LeadProperties = z.infer<typeof leadPropertiesSchema>;

export const INTEREST_LABELS: Record<InterestStatus, string> = { SAVED: "Saved", INTERESTED: "Interested", NOT_INTERESTED: "Not interested", REMOVED: "Removed" };
export const VIEWING_CONFIRMATION_LABELS: Record<ViewingConfirmation, string> = { PENDING: "Awaiting confirmation", CONFIRMED: "Customer confirmed", DECLINED: "Customer declined" };
export const VIEWING_OUTCOME_LABELS: Record<ViewingOutcome, string> = { POSITIVE: "Positive", NEUTRAL: "Neutral", NEGATIVE: "Negative", NO_SHOW: "Did not attend" };

/** "3-bed townhouse, Marisol Yas Gardens". */
export const leadPropertyTitle = (property: LeadProperty) => propertyTitle({ propertyType: property.propertyType, bedrooms: property.bedrooms, name: property.project?.projectName ?? null });

/** Only an available property can be saved, marked interested or viewed. */
export const isOffered = (property: LeadProperty) => !property.archivedAt && property.inventoryStatus === "AVAILABLE";

/** What the lead's shortlist shows; removed properties stay in the data only. */
export const activeShortlist = (data: LeadProperties) => data.shortlist.filter(item => item.status !== "REMOVED");

/** Available properties that fit the lead's requirements and are not on the shortlist yet. */
export function shortlistSuggestions(data: LeadProperties, limit = 10) {
  const taken = new Set(activeShortlist(data).map(item => item.propertyId));
  return data.matches.filter(match => !taken.has(match.property.id)).slice(0, limit).map(match => ({
    propertyId: match.property.id,
    title: leadPropertyTitle(match.property),
    detail: [formatMinorPrice(match.listing.askingPriceMinor, match.listing.currency || "AED"), match.property.community, match.property.propertyReference].filter(Boolean).join(" · "),
  }));
}

const FAILED = "Check what you entered and try again.";
type Checked = { ok: true; body: Record<string, unknown> } | { ok: false; message: string };

/**
 * The request that saves, marks or removes a property. An entry that already exists, also a
 * removed one, is changed rather than added twice, and keeps its feedback unless `notes` is given.
 */
export function interestRequest(data: LeadProperties, leadId: string, propertyId: string, status: InterestStatus, notes?: string | null): Checked {
  const existing = data.shortlist.find(item => item.propertyId === canonicalUuid(propertyId));
  const parsed = leadPropertyInterestSchema.safeParse({
    leadId, propertyId, status, notes: notes === undefined ? existing?.notes ?? null : notes?.trim() || null,
    ...(existing ? { expectedUpdatedAt: existing.updatedAt } : {}),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? FAILED };
  const body: Record<string, unknown> = { ...parsed.data };
  delete body.leadId;
  return { ok: true, body };
}

/** The server books a viewing only for a saved property: whether it must be saved first. */
export function needsSaving(data: LeadProperties, propertyId: string) {
  const status = data.shortlist.find(item => item.propertyId === canonicalUuid(propertyId))?.status;
  return status !== "SAVED" && status !== "INTERESTED";
}

/**
 * How a viewing went, as someone would say it. The server knows "did not attend" as a completed
 * viewing with that outcome.
 */
export const VIEWING_RESULTS = ["PLANNED", "COMPLETED", "NO_SHOW", "CANCELLED"] as const;
export type ViewingResult = (typeof VIEWING_RESULTS)[number];
export const VIEWING_RESULT_LABELS: Record<ViewingResult, string> = { PLANNED: "Still planned", COMPLETED: "Took place", NO_SHOW: "Did not attend", CANCELLED: "Cancelled" };

/** A viewing whose time has passed and that nobody has closed yet. */
export const awaitsResult = (viewing: Pick<LeadViewing, "status" | "scheduledAt">, now: Date) => viewing.status === "SCHEDULED" && Date.parse(viewing.scheduledAt) <= now.getTime();

/** What needs doing first: viewings without a result, then the next ones, then the past ones. */
export function viewingsForCard(viewings: readonly LeadViewing[], now: Date): LeadViewing[] {
  const group = (viewing: LeadViewing) => (awaitsResult(viewing, now) ? 0 : viewing.status === "SCHEDULED" ? 1 : 2);
  return [...viewings].sort((a, b) => {
    const order = group(a) - group(b);
    if (order) return order;
    const time = Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt);
    return group(a) === 1 ? time : -time;
  });
}

/** "Took place · Positive", "Awaiting confirmation", "Result not recorded". */
export function viewingState(viewing: LeadViewing, now: Date): string {
  if (awaitsResult(viewing, now)) return "Result not recorded";
  if (viewing.status === "SCHEDULED") return VIEWING_CONFIRMATION_LABELS[viewing.customerConfirmation];
  if (viewing.status === "CANCELLED") return VIEWING_RESULT_LABELS.CANCELLED;
  if (viewing.outcome === "NO_SHOW") return VIEWING_RESULT_LABELS.NO_SHOW;
  return [VIEWING_RESULT_LABELS.COMPLETED, viewing.outcome ? VIEWING_OUTCOME_LABELS[viewing.outcome] : null].filter(Boolean).join(" · ");
}

/** Who may attend, by the server's rule: owners and admins, or the agent who holds both the lead and the property. */
export function viewingAttendees(data: LeadProperties, viewing: LeadViewing): { id: string; name: string }[] {
  const propertyAgent = data.shortlist.find(item => item.propertyId === viewing.propertyId)?.property.assignedMembershipId ?? null;
  const eligible = data.viewingAssignees
    .filter(member => member.role !== "AGENT" || (member.id === data.leadAssignedMembershipId && member.id === propertyAgent))
    .map(({ id: memberId, name }) => ({ id: memberId, name }));
  const current = viewing.assignedMembershipId;
  if (!current || eligible.some(member => member.id === current)) return eligible;
  const name = viewing.assignedMembership?.userProfile?.displayName?.trim() || viewing.assignedMembership?.email || "Current agent";
  return [{ id: current, name }, ...eligible];
}

export interface ViewingForm {
  result: ViewingResult | null;
  confirmation: ViewingConfirmation;
  /** How the customer liked it; only for a viewing that took place, and optional. */
  impression: Exclude<ViewingOutcome, "NO_SHOW"> | null;
  notes: string;
  attendeeId: string | null;
  followUp: { title: string; dueAt: string } | null;
}

/** The request that records a viewing's result, checked with the web's own schema. */
export function viewingUpdateRequest(leadId: string, viewing: LeadViewing, form: ViewingForm): Checked {
  if (!form.result) return { ok: false, message: "Choose how the viewing went." };
  if (!form.attendeeId) return { ok: false, message: "No one can be set as attending. Assign this lead and property to the same agent, or ask an administrator." };
  const planned = form.result === "PLANNED";
  const parsed = updateLeadPropertyViewingSchema.safeParse({
    leadId, viewingId: viewing.id, expectedUpdatedAt: viewing.updatedAt,
    status: planned ? "SCHEDULED" : form.result === "CANCELLED" ? "CANCELLED" : "COMPLETED",
    outcome: form.result === "NO_SHOW" ? "NO_SHOW" : form.result === "COMPLETED" ? form.impression : null,
    customerConfirmation: form.confirmation,
    notes: form.notes.trim() || null,
    assignedMembershipId: form.attendeeId,
    followUp: planned ? null : form.followUp,
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? FAILED };
  const body: Record<string, unknown> = { ...parsed.data };
  delete body.leadId;
  delete body.viewingId;
  return { ok: true, body };
}
