import "server-only";

import * as sql from "@dataconnect/admin-generated";
import { executeWorkspaceOperation } from "@/lib/firebase/dataconnect";
import { lastInteractionAt } from "@/modules/ai/sales/follow-ups";
import { INTERACTION_KINDS } from "@/modules/ai/sales/scoring";
import { listActivity } from "@/modules/ai/sales/server/store";
import { leadStatusLabels } from "@/modules/leads/status";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";

import { QUIET_CHECKED, QUIET_DAYS, quietCandidates, toQuietLeads, type QuietCandidate } from "../quiet-leads";

const PAGE = 100;
/** The web's AI Sales dashboard reads the same number. */
const MAX_LEADS = 1000;

/**
 * GET /api/mobile/leads/quiet. Every read runs as the member, so agents and managers get leads
 * assigned to them, and owners and administrators the company's. The few leads shown have their own
 * activity read, so "quiet for 20 days" counts from what was really recorded last.
 */
export async function mobileQuietLeads() {
  const context = await requireActiveOrganizationRequest();
  const { request, organizationId } = context;
  const now = Date.now();
  const page = (offset: number) => executeWorkspaceOperation(() => sql.listLeads(request.dc, { organizationId, limit: PAGE, offset, activeOnly: true }, request.options), "ListLeads");
  const [first, activity] = await Promise.all([page(0), listActivity(context, new Date(now - QUIET_DAYS * 86_400_000).toISOString())]);
  const total = Math.min(first.total[0]?.count ?? 0, MAX_LEADS);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(total / PAGE) - 1) }, (_, index) => page((index + 1) * PAGE)));

  const leads: QuietCandidate[] = [first, ...rest].flatMap(result => result.leads).map(lead => ({
    id: canonicalUuid(lead.id),
    name: lead.contact?.fullName ?? lead.fullName,
    status: lead.status,
    stage: lead.pipelineStage?.name ?? leadStatusLabels[lead.status],
    priority: lead.priority,
    assignee: lead.assignedMembership ? lead.assignedMembership.userProfile?.displayName || lead.assignedMembership.email : null,
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
    followUpAt: lead.followUpAt ?? null,
  }));
  const recent = new Set(activity.activities.filter(item => INTERACTION_KINDS.has(item.kind)).map(item => item.leadId).filter((id): id is string => id !== null));
  const checked = await Promise.all(quietCandidates(leads, recent, now).slice(0, QUIET_CHECKED).map(async lead => {
    const { activities } = await executeWorkspaceOperation(() => sql.listLeadActivities(request.dc, { organizationId, leadId: lead.id, limit: 50, offset: 0 }, request.options), "ListLeadActivities");
    return { lead, lastActivityAt: lastInteractionAt(activities.map(item => ({ kind: item.kind, createdAt: item.createdAt }))) };
  }));
  return toQuietLeads(canonicalUuid(organizationId), checked, now);
}
