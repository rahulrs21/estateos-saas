import "server-only";

import { aiConfiguration } from "@/modules/ai/server/anthropic";
import { lastInteractionAt } from "@/modules/ai/sales/follow-ups";
import { evaluateState, latestInsightContent, loadLeadState } from "@/modules/ai/sales/server/service";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { WorkspaceError } from "@/modules/organizations/server/errors";

import { canonicalUuid } from "@/modules/organizations/server/identifiers";

import { toMobileLeadInsights } from "../lead-insights";

/**
 * GET /api/mobile/leads/[leadId]/insights: the rule-based score and next step, and the best
 * property match, read as the member (the lead is authorized in the active company first, and
 * inventory only for members who may see it). Also the last analysis and viewing brief Claude wrote,
 * as stored. No AI call, nothing stored.
 */
export async function mobileLeadInsights(leadId: string) {
  const context = await requireActiveOrganizationRequest();
  const state = await loadLeadState(context, leadId);
  let evaluation: ReturnType<typeof evaluateState> | null = null;
  try {
    evaluation = evaluateState(state);
  } catch (error) {
    // Scoring settings not configured: the card shows no score, the rest still loads.
    if (!(error instanceof WorkspaceError && error.code === "LEAD_SCORING_NOT_CONFIGURED")) throw error;
  }
  const now = Date.now();
  const viewing = (state.property?.viewings ?? [])
    .filter(item => item.status === "SCHEDULED" && Date.parse(item.scheduledAt) > now)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))[0];
  const viewingId = viewing ? canonicalUuid(viewing.id) : null;
  const [analysis, brief] = await Promise.all([
    latestInsightContent(context, state.records, "LEAD_ANALYSIS"),
    viewingId ? latestInsightContent(context, state.records, "VIEWING_BRIEF", row => row.viewingId === viewingId) : null,
  ]);
  const changes = [state.lead.updatedAt, lastInteractionAt(state.raw.activities)].filter((value): value is string => Boolean(value));
  return toMobileLeadInsights({
    companyId: context.organizationId,
    score: evaluation?.result.score ?? null,
    suggestions: evaluation?.suggestions ?? [],
    lead: { preferredLocation: state.raw.lead.preferredLocation ?? null, budgetMin: state.raw.lead.budgetMin ?? null, budgetMax: state.raw.lead.budgetMax ?? null },
    property: state.raw.property ? { reviewed: state.raw.property.reviewed, matches: state.raw.property.matches } : null,
    canAnalyze: aiConfiguration().ok && !state.lead.archivedAt,
    lastChangedAt: changes.sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null,
    analysis,
    viewing: viewing && viewingId ? { id: viewingId, property: viewing.property.propertyReference, scheduledAt: viewing.scheduledAt, brief } : null,
  });
}
