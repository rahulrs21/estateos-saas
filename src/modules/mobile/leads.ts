import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";

import { LEAD_CHANNELS } from "../lead-capture/attribution";
import { leadActivityActor, leadActivityDescription, leadActivityLabel } from "../leads/activity";
import { leadBudget, leadBudgetCompact } from "../leads/presentation";
import { leadStatusLabels, leadStatusOptions } from "../leads/status";
import { isLeadStatus } from "../leads/stage-options";
import { leadStatuses, type LeadDetailData, type LeadListData, type LeadPipeline, type LeadRecord, type LeadStatus } from "../leads/types";
import { COMPANY_ROLES } from "./api";

/**
 * The lead shapes the mobile app reads (GET /api/mobile/leads and /api/mobile/leads/[leadId]).
 * The server builds them from the web's own lead views, keeping only what a phone shows; the app
 * parses them with these schemas. Changes to leads still go through /api/leads/... like the web.
 */

const id = z.string().min(1);
const text = z.string().nullable();
const count = z.number().int().nonnegative();

export const LEAD_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

const memberSchema = z.object({ id, name: z.string() });
export type MobileLeadMember = z.infer<typeof memberSchema>;

export const mobileLeadSummarySchema = z.object({
  id,
  name: z.string(),
  phone: text,
  email: text,
  status: z.enum(leadStatuses),
  /** The pipeline stage's own name (companies can rename stages), or the status label. */
  stage: z.string(),
  priority: z.enum(LEAD_PRIORITIES),
  assignee: memberSchema.nullable(),
  /** What the lead is looking for, in a few words ("Apartment · Dubai Marina"). */
  interest: text,
  /** The budget for list rows ("AED 2.25M – 3.23M", "Up to AED 5M"); null when none was given. Added 2026-12-15. */
  budget: text.optional().default(null),
  /** Where the lead wants to buy or rent ("Yas Island"). Added 2026-12-15. */
  location: text.optional().default(null),
  channel: z.enum(LEAD_CHANNELS).nullable(),
  campaign: text,
  followUpAt: text,
  createdAt: z.string(),
  archived: z.boolean(),
  /** The lead's contact (dashed form), so a contact's screen can list its leads. Added 2026-12-17. */
  contactId: text.optional().default(null),
  /** The top of the budget (max, else min) with its currency, for pipeline column values. Added 2026-12-17. */
  topBudget: z.object({ amount: z.number().nonnegative(), currency: z.string() }).nullable().optional().default(null),
});
export type MobileLeadSummary = z.infer<typeof mobileLeadSummarySchema>;

const compactNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/**
 * A pipeline column's value, as the web's kanban works it out: the sum of each lead's top budget,
 * shown only when the column's budgets share one currency ("AED 12.4M"). Null when no lead has a
 * budget or the currencies differ.
 */
export function pipelineColumnValue(leads: readonly Pick<MobileLeadSummary, "topBudget">[]): string | null {
  const values = leads.flatMap(lead => (lead.topBudget ? [lead.topBudget] : []));
  if (!values.length || new Set(values.map(value => value.currency)).size > 1) return null;
  return `${values[0]!.currency} ${compactNumber.format(values.reduce((sum, value) => sum + value.amount, 0))}`;
}

/** GET /api/mobile/leads: one page of leads, with what the filters offer. */
export const mobileLeadListSchema = z.object({
  companyId: id,
  /** The signed-in member, for "Assigned to me". */
  membershipId: id,
  role: z.enum(COMPANY_ROLES),
  leads: z.array(mobileLeadSummarySchema),
  total: count,
  page: z.number().int().positive(),
  hasNext: z.boolean(),
  metrics: z.object({ total: count, new: count, qualified: count, won: count }),
  /** Stage filter choices, in pipeline order (filtering is by status, as on the web). */
  stages: z.array(z.object({ status: z.enum(leadStatuses), name: z.string() })),
  assignees: z.array(memberSchema),
});
export type MobileLeadList = z.infer<typeof mobileLeadListSchema>;

const pipelineSchema = z.object({
  id,
  isDefault: z.boolean(),
  stages: z.array(z.object({ id, name: z.string(), position: z.number(), status: z.string() })),
});

/** GET /api/mobile/leads/[leadId]: everything the lead screen shows. */
export const mobileLeadDetailSchema = z.object({
  companyId: id,
  membershipId: id,
  role: z.enum(COMPANY_ROLES),
  lead: mobileLeadSummarySchema.extend({
    leadNumber: text,
    pipelineId: text,
    pipelineStageId: text,
    archivedAt: text,
    alternatePhone: text,
    nationality: text,
    preferredLanguage: text,
    source: text,
    branch: text,
    transactionType: z.enum(["BUY", "RENT", "INVEST"]).nullable(),
    propertyType: text,
    preferredLocation: text,
    propertyInterest: text,
    bedrooms: text,
    /** Formatted ("AED 1,200,000 – 1,500,000"), or null when no budget was given. */
    budget: text,
    /** The same, compact ("AED 1.2M – 1.5M"), for Lead detail's requirements. Added 2026-12-15. */
    budgetShort: text.optional().default(null),
    followUpNote: text,
    updatedAt: z.string(),
  }),
  pipelines: z.array(pipelineSchema),
  /** Newest first; the first 25 entries. */
  timeline: z.array(z.object({
    id,
    kind: z.string(),
    title: z.string(),
    actor: z.string(),
    description: text,
    note: text,
    createdAt: z.string(),
  })),
  hasMoreActivities: z.boolean(),
  followUps: z.array(z.object({
    id,
    title: z.string(),
    dueAt: z.string(),
    status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]),
    completedAt: text,
    assignee: text,
  })),
  followUpTotal: count,
  /** What the visitor wrote, when the lead came from a website form or landing page. */
  enquiry: z.object({ message: text, receivedAt: z.string() }).nullable(),
  canManageAssignments: z.boolean(),
  /** Agents the lead can be assigned to (with its current one, even if no longer assignable). */
  assignees: z.array(memberSchema),
});
export type MobileLeadDetail = z.infer<typeof mobileLeadDetailSchema>;

const memberName = (member: { email: string; userProfile?: { displayName: string } | null }) => member.userProfile?.displayName?.trim() || member.email;
const clean = (value: string | null | undefined) => value?.trim() || null;

function interestOf(lead: LeadRecord) {
  const parts = [clean(lead.propertyType), clean(lead.preferredLocation)].filter(Boolean);
  return parts.length ? parts.join(" · ") : clean(lead.propertyInterest);
}

function summary(lead: LeadRecord): MobileLeadSummary {
  return {
    id: lead.id,
    name: lead.fullName,
    phone: clean(lead.phone),
    email: clean(lead.email),
    status: lead.status,
    stage: lead.pipelineStage?.name?.trim() || leadStatusLabels[lead.status],
    priority: lead.priority ?? "NORMAL",
    assignee: lead.assignedMembership ? { id: lead.assignedMembership.id, name: memberName(lead.assignedMembership) } : null,
    interest: interestOf(lead),
    budget: leadBudgetCompact(lead),
    location: clean(lead.preferredLocation),
    channel: lead.origin?.channel ?? null,
    campaign: lead.origin?.campaign ?? null,
    followUpAt: lead.followUpAt ?? null,
    createdAt: lead.createdAt,
    archived: Boolean(lead.archivedAt),
    contactId: lead.contactId ? canonicalUuid(lead.contactId) : null,
    topBudget: (lead.budgetMax ?? lead.budgetMin) != null ? { amount: (lead.budgetMax ?? lead.budgetMin)!, currency: lead.currency || "AED" } : null,
  };
}

/** The default pipeline's stages in order, one per status; the plain statuses when there is no pipeline. */
function stageFilters(pipelines: readonly LeadPipeline[]) {
  const pipeline = pipelines.find(entry => entry.isDefault) ?? pipelines[0];
  const seen = new Set<LeadStatus>();
  const stages = (pipeline?.stages ?? []).slice().sort((a, b) => a.position - b.position).flatMap(stage => {
    if (!isLeadStatus(stage.status) || seen.has(stage.status)) return [];
    seen.add(stage.status);
    return [{ status: stage.status, name: stage.name }];
  });
  return stages.length ? stages : leadStatusOptions.filter(status => status !== "CONVERTED").map(status => ({ status, name: leadStatusLabels[status] }));
}

export function toMobileLeadList(data: LeadListData): MobileLeadList {
  return {
    companyId: canonicalUuid(data.organization.id),
    membershipId: data.membership.id,
    role: data.membership.role,
    leads: data.leads.map(summary),
    total: data.total,
    page: data.filters.page,
    hasNext: data.hasNext,
    metrics: data.metrics,
    stages: stageFilters(data.pipelines),
    assignees: data.assignees.map(member => ({ id: member.id, name: memberName(member) })),
  };
}

export function toMobileLeadDetail(data: LeadDetailData): MobileLeadDetail {
  const { lead } = data;
  const hasBudget = lead.budgetMin != null || lead.budgetMax != null;
  return {
    companyId: canonicalUuid(data.organization.id),
    membershipId: data.membership.id,
    role: data.membership.role,
    lead: {
      ...summary(lead),
      leadNumber: lead.leadNumber ?? null,
      pipelineId: lead.pipelineId ?? null,
      pipelineStageId: lead.pipelineStageId ?? null,
      archivedAt: lead.archivedAt ?? null,
      alternatePhone: clean(lead.contact?.alternatePhone),
      nationality: clean(lead.contact?.nationality),
      preferredLanguage: clean(lead.contact?.preferredLanguage),
      source: clean(lead.source),
      branch: lead.branch?.name ?? null,
      transactionType: lead.transactionType ?? null,
      propertyType: clean(lead.propertyType),
      preferredLocation: clean(lead.preferredLocation),
      propertyInterest: clean(lead.propertyInterest),
      bedrooms: clean(lead.bedroomPreference),
      budget: hasBudget ? leadBudget(lead) : null,
      budgetShort: leadBudgetCompact(lead),
      followUpNote: clean(lead.followUpNote),
      updatedAt: lead.updatedAt,
    },
    pipelines: data.pipelines.map(pipeline => ({
      id: pipeline.id,
      isDefault: pipeline.isDefault,
      stages: pipeline.stages.map(({ id: stageId, name, position, status }) => ({ id: stageId, name, position, status })),
    })),
    timeline: data.activities.map(activity => ({
      id: activity.id,
      kind: activity.kind,
      title: leadActivityLabel(activity.kind),
      actor: leadActivityActor(activity),
      description: leadActivityDescription(activity, data.assignees),
      note: clean(activity.note),
      createdAt: activity.createdAt,
    })),
    hasMoreActivities: data.hasMoreActivities,
    followUps: data.followUps.map(followUp => ({
      id: followUp.id,
      title: followUp.title,
      dueAt: followUp.dueAt,
      status: followUp.status,
      completedAt: followUp.completedAt ?? null,
      assignee: followUp.assignedUser ? memberName(followUp.assignedUser) : null,
    })),
    followUpTotal: data.followUpTotal,
    enquiry: data.enquiry ? { message: clean(data.enquiry.message), receivedAt: data.enquiry.receivedAt } : null,
    canManageAssignments: data.canManageAssignments,
    assignees: data.canManageAssignments ? data.assignees.map(member => ({ id: member.id, name: memberName(member) })) : [],
  };
}
