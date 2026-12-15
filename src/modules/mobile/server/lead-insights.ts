import "server-only";

import { evaluateState, loadLeadState } from "@/modules/ai/sales/server/service";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { WorkspaceError } from "@/modules/organizations/server/errors";

import { toMobileLeadInsights } from "../lead-insights";

/**
 * GET /api/mobile/leads/[leadId]/insights: the rule-based score and next step, and the best
 * property match, read as the member (the lead is authorized in the active company first, and
 * inventory only for members who may see it). No AI call, nothing stored.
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
  return toMobileLeadInsights({
    companyId: context.organizationId,
    score: evaluation?.result.score ?? null,
    suggestions: evaluation?.suggestions ?? [],
    lead: { preferredLocation: state.raw.lead.preferredLocation ?? null, budgetMin: state.raw.lead.budgetMin ?? null, budgetMax: state.raw.lead.budgetMax ?? null },
    property: state.raw.property ? { reviewed: state.raw.property.reviewed, matches: state.raw.property.matches } : null,
  });
}
