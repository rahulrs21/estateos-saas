import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";

import type { LeadFormData } from "../leads/types";
import { leadStatuses } from "../leads/types";
import { createLeadSchema, updateLeadSchema } from "../leads/validation";
import { COMPANY_ROLES } from "./api";
import { LEAD_PRIORITIES } from "./leads";

/**
 * Creating and editing a lead in the mobile app (GET /api/mobile/lead-form). The app builds the
 * same request body as the web's lead form and checks it with the same schemas before sending it
 * to POST /api/leads or PATCH /api/leads/[leadId], where the server checks it again.
 */

const id = z.string().min(1);
const text = z.string().nullable();
const TRANSACTION_TYPES = ["BUY", "RENT", "INVEST"] as const;

export const mobileLeadFormSchema = z.object({
  companyId: id,
  membershipId: id,
  role: z.enum(COMPANY_ROLES),
  /** Owners and admins choose the assignee; managers do when creating. Everyone else saves leads as their own. */
  canManageAssignments: z.boolean(),
  sources: z.array(z.object({ id, name: z.string(), sourceType: z.string() })),
  branches: z.array(z.object({ id, name: z.string() })),
  assignees: z.array(z.object({ id, name: z.string() })),
  campaigns: z.array(z.object({ key: z.string(), label: z.string() })),
  /** Creating a lead from an inbox conversation: it is prefilled from it and the conversation is linked to the new lead. */
  fromConversation: z.object({ id, channel: z.string(), customerIdentity: z.string(), customerName: text, adHeadline: text }).nullable(),
  /** The lead being edited; null when creating one. */
  lead: z.object({
    id,
    status: z.enum(leadStatuses),
    archived: z.boolean(),
    fullName: z.string(),
    email: text,
    phone: text,
    alternatePhone: text,
    nationality: text,
    sourceId: text,
    /** A source recorded as text before sources were a list. */
    source: text,
    propertyInterest: text,
    preferredLocation: text,
    propertyType: text,
    transactionType: z.enum(TRANSACTION_TYPES).nullable(),
    budgetMin: z.number().nullable(),
    budgetMax: z.number().nullable(),
    currency: text,
    bedroomPreference: text,
    priority: z.enum(LEAD_PRIORITIES),
    branchId: text,
    assignedMembershipId: text,
  }).nullable(),
});
export type MobileLeadForm = z.infer<typeof mobileLeadFormSchema>;

const memberName = (member: { email: string; userProfile?: { displayName: string } | null }) => member.userProfile?.displayName?.trim() || member.email;

export function toMobileLeadForm(data: LeadFormData): MobileLeadForm {
  const { lead } = data;
  return {
    companyId: canonicalUuid(data.organization.id),
    membershipId: data.membership.id,
    role: data.membership.role,
    canManageAssignments: data.canManageAssignments,
    sources: data.sources.map(({ id: sourceId, name, sourceType }) => ({ id: sourceId, name, sourceType })),
    branches: data.branches.map(({ id: branchId, name }) => ({ id: branchId, name })),
    assignees: data.assignees.map(member => ({ id: member.id, name: memberName(member) })),
    campaigns: data.campaigns,
    fromConversation: !lead && data.fromConversation ? {
      id: data.fromConversation.id,
      channel: data.fromConversation.channel,
      customerIdentity: data.fromConversation.customerIdentity,
      customerName: data.fromConversation.customerName,
      adHeadline: data.fromConversation.adHeadline,
    } : null,
    lead: lead ? {
      id: lead.id,
      status: lead.status,
      archived: Boolean(lead.archivedAt),
      fullName: lead.fullName,
      email: lead.email ?? null,
      phone: lead.phone ?? null,
      alternatePhone: lead.contact?.alternatePhone ?? null,
      nationality: lead.contact?.nationality ?? null,
      sourceId: lead.sourceId ?? null,
      source: lead.source ?? null,
      propertyInterest: lead.propertyInterest ?? null,
      preferredLocation: lead.preferredLocation ?? null,
      propertyType: lead.propertyType ?? null,
      transactionType: lead.transactionType ?? null,
      budgetMin: lead.budgetMin ?? null,
      budgetMax: lead.budgetMax ?? null,
      currency: lead.currency ?? null,
      bedroomPreference: lead.bedroomPreference ?? null,
      priority: lead.priority ?? "NORMAL",
      branchId: lead.branchId ?? null,
      assignedMembershipId: lead.assignedMembershipId ?? null,
    } : null,
  };
}

/** What the form holds while someone types: text as typed, choices as IDs ("" for none). */
export interface MobileLeadFormValues {
  fullName: string;
  phone: string;
  email: string;
  alternatePhone: string;
  nationality: string;
  propertyInterest: string;
  preferredLocation: string;
  propertyType: string;
  transactionType: (typeof TRANSACTION_TYPES)[number];
  budgetMin: string;
  budgetMax: string;
  currency: string;
  bedroomPreference: string;
  priority: (typeof LEAD_PRIORITIES)[number];
  /** A source ID, "legacy" to keep a text source, or "" for none. */
  sourceId: string;
  branchId: string;
  assignedMembershipId: string;
  /** New leads only. */
  campaign: string;
  initialNote: string;
  /** An ISO time, or null for no follow-up. */
  initialFollowUpAt: string | null;
  initialFollowUpNote: string;
}

export type LeadFormField = keyof MobileLeadFormValues;

/** The starting values: the lead's own when editing, the web form's defaults when creating. */
export function initialLeadFormValues(form: MobileLeadForm): MobileLeadFormValues {
  const { lead, fromConversation } = form;
  const amount = (value: number | null | undefined) => (value == null ? "" : String(value));
  return {
    // As on the web: a lead from a conversation starts with the customer's name and their number or address.
    fullName: lead?.fullName ?? fromConversation?.customerName ?? "",
    phone: lead?.phone ?? (fromConversation?.channel === "WHATSAPP" ? fromConversation.customerIdentity : ""),
    email: lead?.email ?? (fromConversation?.channel === "EMAIL" ? fromConversation.customerIdentity : ""),
    alternatePhone: lead?.alternatePhone ?? "",
    nationality: lead?.nationality ?? "",
    propertyInterest: lead?.propertyInterest ?? "",
    preferredLocation: lead?.preferredLocation ?? "",
    propertyType: lead?.propertyType ?? "",
    transactionType: lead?.transactionType ?? "BUY",
    budgetMin: amount(lead?.budgetMin),
    budgetMax: amount(lead?.budgetMax),
    currency: lead?.currency ?? "AED",
    bedroomPreference: lead?.bedroomPreference ?? "",
    priority: lead?.priority ?? "NORMAL",
    sourceId: lead ? (lead.sourceId ?? (lead.source ? "legacy" : "")) : (form.sources.find(source => source.sourceType === "MANUAL")?.id ?? ""),
    branchId: lead?.branchId ?? "",
    assignedMembershipId: lead ? (lead.assignedMembershipId ?? "") : "",
    campaign: "",
    initialNote: "",
    initialFollowUpAt: null,
    initialFollowUpNote: "",
  };
}

/** Plain messages for the fields whose schema has none of its own. */
const FIELD_MESSAGES: Partial<Record<LeadFormField, string>> = {
  fullName: "Enter at least two characters.",
  email: "Enter a valid email address.",
  phone: "Enter a valid phone number, with the country code when known.",
  alternatePhone: "Enter a valid phone number, with the country code when known.",
  nationality: "Use up to 80 characters.",
  budgetMin: "Enter an amount of 0 or more.",
  budgetMax: "Enter an amount of 0 or more, at least the minimum.",
  currency: "Use a three-letter currency code, such as AED.",
  initialFollowUpAt: "Choose a future time within one year.",
};

export type LeadFormRequest =
  | { ok: true; method: "POST" | "PATCH"; path: string; body: Record<string, unknown> }
  | { ok: false; message: string; fieldErrors: Partial<Record<LeadFormField, string>> };

/**
 * The request that saves the form, built and checked exactly like the web's lead form:
 * the same fields, the same assignment rule and the same schemas.
 */
export function leadFormRequest(values: MobileLeadFormValues, form: MobileLeadForm): LeadFormRequest {
  const optional = (value: string) => value.trim() || null;
  const budget = (value: string) => {
    const cleaned = value.replace(/[\s,]/g, "");
    return cleaned ? Number(cleaned) : null;
  };
  const { lead } = form;
  const source = form.sources.find(entry => entry.id === values.sourceId);
  const input = {
    fullName: values.fullName,
    email: optional(values.email),
    phone: optional(values.phone),
    alternatePhone: optional(values.alternatePhone),
    nationality: optional(values.nationality),
    sourceId: values.sourceId === "legacy" ? null : values.sourceId || null,
    source: source?.name ?? (values.sourceId === "legacy" ? lead?.source ?? null : null),
    propertyInterest: optional(values.propertyInterest),
    preferredLocation: optional(values.preferredLocation),
    propertyType: optional(values.propertyType),
    transactionType: values.transactionType,
    budgetMin: budget(values.budgetMin),
    budgetMax: budget(values.budgetMax),
    currency: values.currency.trim() || "AED",
    bedroomPreference: optional(values.bedroomPreference),
    priority: values.priority,
    branchId: values.branchId || null,
    // As on the web: only members who manage assignments choose; everyone else saves the lead as their own.
    assignedMembershipId: form.canManageAssignments ? values.assignedMembershipId || null : form.membershipId,
    ...(form.fromConversation && !lead ? { fromConversationId: form.fromConversation.id } : {}),
    ...(!lead ? {
      // The conversation gives a lead from the inbox its source, so it takes no campaign (as on the web).
      ...(form.fromConversation ? {} : { campaign: optional(values.campaign) }),
      initialNote: optional(values.initialNote),
      initialFollowUpAt: values.initialFollowUpAt,
      initialFollowUpNote: optional(values.initialFollowUpNote),
    } : {}),
  };

  const parsed = lead
    ? updateLeadSchema.safeParse({ ...input, leadId: lead.id, status: lead.status })
    : createLeadSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<LeadFormField, string>> = {};
    for (const issue of parsed.error.issues) {
      // Whole-form rules (the budget range) are reported on the maximum, as on the web.
      const field = (issue.path[0] ?? "budgetMax") as LeadFormField;
      fieldErrors[field] ??= FIELD_MESSAGES[field] ?? issue.message;
    }
    const formRule = parsed.error.issues.find(issue => issue.path.length === 0);
    return { ok: false, message: formRule?.message ?? "Check the highlighted fields and try again.", fieldErrors };
  }

  const body: Record<string, unknown> = { ...parsed.data };
  delete body.leadId;
  return lead
    ? { ok: true, method: "PATCH", path: `/api/leads/${lead.id}`, body }
    : { ok: true, method: "POST", path: "/api/leads", body };
}

/** POST /api/leads answers with the new lead and anything worth a second look. */
export const createdLeadSchema = z.object({
  lead: z.object({ id }),
  possibleDuplicates: z.array(z.unknown()).optional(),
  warnings: z.array(z.string()).optional(),
  /** Set when the lead was created from a conversation and linked to it. */
  conversation: z.object({ id, sourceAdded: z.boolean() }).optional(),
});
