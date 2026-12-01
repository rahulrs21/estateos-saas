import "server-only";

import { z } from "zod";
import {
  getLead, listBranches, listLeadAssignees, listLeadActivities,
  getLeadMetrics, listLeadFollowUps, getLeadAttribution, leadCampaignOptions,
  type GetLeadData, type GetLeadAttributionData,
} from "@dataconnect/admin-generated";
import { executeWorkspaceOperation } from "@/lib/firebase/dataconnect";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { validateInput } from "@/modules/organizations/server/validation";
import { leadIdInputSchema, leadPageFiltersSchema } from "../validation";
import { leadAdEnquiryFrom, leadEnquiryFrom, oldestActivityPlace, resolveLeadDateRange } from "../presentation";
import type { LeadRecord, LeadWorkspace, LeadListData, LeadDetailData, LeadFormData, LeadOrigin, LeadSourceRecord } from "../types";
import { campaignLabel, campaignOptions, type LeadChannel } from "@/modules/lead-capture/attribution";
import { getConversation } from "@/modules/inbox/server/conversations";
import { leadListOperation, leadQueryVariables } from "./service";
import { ensureLeadConfiguration } from "./crm-service";

type Context = Awaited<ReturnType<typeof requireActiveOrganizationRequest>>;
export type LeadSearchParams = Record<string, string | string[] | undefined>;

type OriginRow = {channel: string; platform: string; campaignKey?: string | null; utmCampaign?: string | null; metaCampaignName?: string | null; metaAdName?: string | null};
function leadOrigin(row: OriginRow | null | undefined): LeadOrigin | null {
  return row ? {channel: row.channel as LeadChannel, platform: row.platform, campaignKey: row.campaignKey ?? null, campaign: campaignLabel(row)} : null;
}

type AiCallRow = {outcome?: string | null; callbackAt?: string | null; requirementsJson?: string | null};

function leadRecord(row: NonNullable<GetLeadData["lead"]>, origin?: OriginRow | null, aiCall?: AiCallRow | null): LeadRecord {
  return {
    id: canonicalUuid(row.id), organizationId: canonicalUuid(row.organizationId),
    fullName: row.contact?.fullName ?? row.fullName,
    email: row.contact ? row.contact.email : row.email,
    phone: row.contact ? row.contact.phone : row.phone, source: row.source, status: row.status,
    branchId: row.branchId ? canonicalUuid(row.branchId) : null,
    assignedMembershipId: row.assignedMembershipId ? canonicalUuid(row.assignedMembershipId) : null,
    branch: row.branch ? { ...row.branch, id: canonicalUuid(row.branch.id) } : null,
    assignedMembership: row.assignedMembership ? { ...row.assignedMembership, id: canonicalUuid(row.assignedMembership.id) } : null,
    followUpAt: row.followUpAt, followUpNote: row.followUpNote,
    createdAt: row.createdAt, updatedAt: row.updatedAt,
    contactId: row.contactId ? canonicalUuid(row.contactId) : null,
    contact: row.contact ? {...row.contact, id: canonicalUuid(row.contact.id)} : null,
    leadNumber: row.leadNumber ? canonicalUuid(row.leadNumber) : null,
    sourceId: row.sourceId ? canonicalUuid(row.sourceId) : null,
    pipelineId: row.pipelineId ? canonicalUuid(row.pipelineId) : null,
    pipelineStageId: row.pipelineStageId ? canonicalUuid(row.pipelineStageId) : null,
    pipelineStage: row.pipelineStage ? {...row.pipelineStage,id:canonicalUuid(row.pipelineStage.id)} : null,
    propertyInterest: row.propertyInterest, preferredLocation: row.preferredLocation, propertyType: row.propertyType,
    transactionType: row.transactionType, budgetMin: row.budgetMin, budgetMax: row.budgetMax,
    currency: row.currency, bedroomPreference: row.bedroomPreference, priority: row.priority,
    archivedAt: row.archivedAt, nextFollowUpAt: row.followUpAt,
    ...(origin !== undefined ? {origin: leadOrigin(origin)} : {}),
    ...(aiCall !== undefined ? {aiCall: aiCall ? {outcome: aiCall.outcome ?? null, callbackAt: aiCall.callbackAt ?? null, hasRequirements: Boolean(aiCall.requirementsJson)} : null} : {}),
  };
}

/** Phase 7E.3: the Source card's record, with the click IDs that were present. */
function leadSourceRecord(row: NonNullable<GetLeadAttributionData["attribution"]> | null | undefined): LeadSourceRecord | null {
  if (!row) return null;
  const clickIds = ([["gclid", row.gclid], ["fbclid", row.fbclid], ["ttclid", row.ttclid], ["ctwa_clid", row.ctwaClid]] as const)
    .filter((entry): entry is readonly ["gclid" | "fbclid" | "ttclid" | "ctwa_clid", string] => Boolean(entry[1])).map(([name, value]) => ({name, value}));
  return {
    ...leadOrigin(row)!, utmSource: row.utmSource ?? null, utmMedium: row.utmMedium ?? null, utmCampaign: row.utmCampaign ?? null, utmContent: row.utmContent ?? null, utmTerm: row.utmTerm ?? null,
    metaCampaignId: row.metaCampaignId ?? null, metaCampaignName: row.metaCampaignName ?? null, metaAdsetId: row.metaAdsetId ?? null, metaAdsetName: row.metaAdsetName ?? null,
    metaAdId: row.metaAdId ?? null, metaAdName: row.metaAdName ?? null, metaFormId: row.metaFormId ?? null,
    landingHost: row.landingHost ?? null, landingPath: row.landingPath ?? null, referrerHost: row.referrerHost ?? null, clickIds, capturedAt: row.capturedAt,
  };
}

async function workspace(context: Context): Promise<LeadWorkspace> {
  const { request, organizationId, organization, membership } = context;
  const [branches, assignees, configuration, campaigns] = await Promise.all([
    executeWorkspaceOperation(() => listBranches(request.dc, { organizationId }, request.options), "ListBranches"),
    executeWorkspaceOperation(() => listLeadAssignees(request.dc, { organizationId, limit: 100 }, request.options), "ListLeadAssignees"),
    ensureLeadConfiguration(context),
    executeWorkspaceOperation(() => leadCampaignOptions(request.dc, { organizationId }, request.options), "LeadCampaignOptions"),
  ]);
  return {
    organization: { id: canonicalUuid(organizationId), name: organization.name },
    membership: { id: canonicalUuid(membership.id), role: membership.role },
    canManageAssignments: ["OWNER", "ADMIN", "MANAGER"].includes(membership.role),
    branches: branches.branches.map(row => ({ id: canonicalUuid(row.id), name: row.name })),
    assignees: assignees.memberships.map(row => ({ ...row, id: canonicalUuid(row.id) })),
    pipelines: configuration.pipelines.map(row => ({id: canonicalUuid(row.id), name: row.name, isDefault: row.isDefault, stages: row.pipelineStages_on_pipeline.map(stage => ({...stage, id: canonicalUuid(stage.id)}))})),
    sources: configuration.leadSources.map(row => ({...row, id: canonicalUuid(row.id)})),
    campaigns: campaignOptions(campaigns.campaigns),
  };
}

function filterInput(params: LeadSearchParams) {
  const value: Record<string, unknown> = {};
  for (const key of ["search", "status", "branchId", "assignedMembershipId", "sourceId", "priority", "channel", "campaign", "aiCall", "createdFrom", "createdTo", "range", "sort", "view", "followUp", "page", "pageSize"]) {
    if (params[key] !== undefined) {
      if (Array.isArray(params[key])) throw new WorkspaceError("VALIDATION_ERROR", 400, "Each lead filter must have a single value.");
      value[key] = params[key];
    }
  }
  // Older links carry only dates: they mean a custom range.
  if (value.range === undefined && (value.createdFrom || value.createdTo)) value.range = "CUSTOM";
  const filters = validateInput(leadPageFiltersSchema, value);
  return { ...filters, ...resolveLeadDateRange(filters.range, filters) };
}

export async function getLeadsPageData(params: LeadSearchParams = {}): Promise<LeadListData> {
  const context = await requireActiveOrganizationRequest();
  const filters = filterInput(params);
  const variables = leadQueryVariables(context.organizationId, {
    search: filters.search, status: filters.status || undefined,
    branchId: filters.branchId || undefined, assignedMembershipId: filters.assignedMembershipId || undefined,
    sourceId: filters.sourceId || undefined, priority: filters.priority || undefined,
    channel: filters.channel || undefined, campaign: filters.campaign || undefined, aiCall: filters.aiCall || undefined,
    createdFrom: filters.createdFrom || undefined, createdTo: filters.createdTo || undefined, sort: filters.sort,
    followUp: filters.followUp, limit: filters.pageSize, offset: (filters.page - 1) * filters.pageSize,
  });
  const [choices, result, metrics] = await Promise.all([
    workspace(context),
    executeWorkspaceOperation(() => leadListOperation(filters.sort)(context.request.dc, variables, context.request.options), "ListLeads"),
    executeWorkspaceOperation(() => getLeadMetrics(context.request.dc, {organizationId: context.organizationId}, context.request.options), "GetLeadMetrics"),
  ]);
  const total = result.total[0]?.count ?? 0;
  return { ...choices, filters, total, leads: result.leads.map(row => leadRecord(row as unknown as NonNullable<GetLeadData["lead"]>, row.leadAttribution_on_lead ?? null, row.aiCalls[0] ?? null)), hasNext: filters.page * filters.pageSize < total,
    metrics: {total: metrics.total[0]?.count ?? 0, new: metrics.newLeads[0]?.count ?? 0, qualified: metrics.qualified[0]?.count ?? 0, won: metrics.won[0]?.count ?? 0},
  };
}

async function accessibleLead(context: Context, id: string) {
  const variables = validateInput(leadIdInputSchema, { leadId: id });
  const result = await executeWorkspaceOperation(() => getLead(context.request.dc, { ...variables, organizationId: context.organizationId }, context.request.options), "GetLead");
  if (!result.lead) throw new WorkspaceError("NOT_FOUND", 404, "This lead is unavailable.");
  return leadRecord(result.lead);
}

function retainCurrentAssignee(data: LeadWorkspace, lead: LeadRecord): LeadWorkspace {
  if (lead.assignedMembership && !data.assignees.some(row => row.id === lead.assignedMembershipId)) {
    return { ...data, assignees: [...data.assignees, lead.assignedMembership] };
  }
  return data;
}

export async function getLeadDetailData(id: string, rawActivityPage: unknown = undefined, rawFollowUpPage: unknown = undefined): Promise<LeadDetailData> {
  const context = await requireActiveOrganizationRequest();
  const activityPage = validateInput(z.coerce.number().int().min(1).max(401).default(1), rawActivityPage);
  const followUpPage = validateInput(z.coerce.number().int().min(1).max(1001).default(1), rawFollowUpPage);
  const lead = await accessibleLead(context, id);
  const [choices, timeline, followUps, attribution] = await Promise.all([
    workspace(context),
    executeWorkspaceOperation(() => listLeadActivities(context.request.dc, {
      organizationId: context.organizationId, leadId: lead.id, limit: 25, offset: (activityPage - 1) * 25,
    }, context.request.options), "ListLeadActivities"),
    executeWorkspaceOperation(() => listLeadFollowUps(context.request.dc, {
      organizationId: context.organizationId, leadId: lead.id, limit: 10, offset: (followUpPage - 1) * 10,
    }, context.request.options), "ListLeadFollowUps"),
    executeWorkspaceOperation(() => getLeadAttribution(context.request.dc, {organizationId: context.organizationId, leadId: lead.id}, context.request.options), "GetLeadAttribution"),
  ]);
  // A lead from a website form or landing page starts with its capture, so its oldest activity holds the visitor's message.
  // It is on this page when the page reaches the end of the timeline; otherwise one more read fetches only that entry.
  const place = oldestActivityPlace({total: timeline.total[0]?.count ?? 0, page: activityPage, pageSize: 25, loaded: timeline.activities.length});
  const oldest = place === "LOADED" ? timeline.activities.at(-1) ?? null : place
    ? (await executeWorkspaceOperation(() => listLeadActivities(context.request.dc, {
      organizationId: context.organizationId, leadId: lead.id, limit: 1, offset: place.offset,
    }, context.request.options), "ListLeadActivities")).activities[0] ?? null : null;
  const enquiry = leadEnquiryFrom(oldest);
  const adEnquiry = leadAdEnquiryFrom(oldest);
  return {
    ...retainCurrentAssignee(choices, lead), lead, activityPage, enquiry, adEnquiry, source: leadSourceRecord(attribution.attribution),
    activities: timeline.activities.map(row => ({ ...row, id: canonicalUuid(row.id), organizationId: canonicalUuid(context.organizationId) })),
    hasMoreActivities: activityPage * 25 < (timeline.total[0]?.count ?? 0),
    followUps: followUps.followUps.map(row => ({...row, id: canonicalUuid(row.id), assignedUserId: canonicalUuid(row.assignedUserId), assignedUser: row.assignedUser ? {...row.assignedUser, id: canonicalUuid(row.assignedUser.id)} : null})),
    followUpPage, followUpTotal: followUps.total[0]?.count ?? 0,
    hasMoreFollowUps: followUpPage * 10 < (followUps.total[0]?.count ?? 0),
  };
}

export async function getLeadFormData(id?: string, options: {fromConversationId?: string; prefill?: {fullName?: string; phone?: string}} = {}): Promise<LeadFormData> {
  const context = await requireActiveOrganizationRequest();
  // Authorize the record before fetching editor choices; no global lead lookup.
  const lead = id ? await accessibleLead(context, id) : null;
  // Phase 7E.2: a conversation the member can see (the inbox's own visibility rule), to prefill and link the new lead.
  const conversation = !id && options.fromConversationId ? await getConversation(context, options.fromConversationId) : null;
  const fromConversation = conversation ? {id: conversation.id, channel: conversation.channel, customerIdentity: conversation.customerIdentity, customerName: conversation.customerName ?? null, adHeadline: conversation.adHeadline ?? null} : null;
  const choices = await workspace(context);
  const formChoices = lead && context.membership.role === "MANAGER"
    ? { ...choices, canManageAssignments: false }
    : choices;
  // Phase 7G.1: a shared contact's name and number (untrusted query values: bounded, the number kept only if phone-like).
  const prefillName = options.prefill?.fullName?.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 160) || null;
  const prefillPhone = options.prefill?.phone && /^\+?\d{4,20}$/.test(options.prefill.phone) ? options.prefill.phone : null;
  const prefill = !id && (prefillName || prefillPhone) ? { fullName: prefillName, phone: prefillPhone } : null;
  return { ...(lead ? retainCurrentAssignee(formChoices, lead) : formChoices), lead, fromConversation, prefill };
}
