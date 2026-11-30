import "server-only";

import { stableUuid } from "@/modules/automations/ids";
import { rulesFrom } from "@/modules/communications/compliance";
import type { CallStatus } from "@/modules/communications/model";
import { sdk } from "@/modules/communications/server/data";
import { worker } from "./data";
import type { AiCallAnalysis } from "../analysis";
import type { AiCallOutcome } from "../model";
import { planOutcome } from "../outcomes";
import type { LeadRequirementField } from "../requirements";

/*
 * Records a finished AI call (docs/AI_CALLING_AGENT_PLAN.md#outcomes), from the
 * provider's signed call_analyzed webhook or from the development simulator.
 * One transaction (CompleteAiCallJob) writes everything, under IDs derived from
 * the job, so a repeated delivery changes nothing: the job is no longer CALLING.
 */

/** The connection status a simulated call ends with (a real call's comes from the provider's own events). */
export function simulatedCallStatus(outcome: AiCallOutcome): CallStatus {
  if (outcome === "NO_ANSWER" || outcome === "VOICEMAIL") return "NO_ANSWER";
  if (outcome === "BUSY") return "BUSY";
  if (outcome === "FAILED") return "FAILED";
  return "COMPLETED";
}

const SLOT_COUNT = 6;

export type CompleteResult = {recorded: true; outcome: AiCallOutcome} | {recorded: false; reason: "NOT_FOUND" | "NOT_CALLING" | "NO_ACTOR"};

/**
 * Applies a result to a job that is CALLING. `callStatus` is set only when EstateOS owns the call's
 * status (simulated calls, or a provider that refused to start the call); otherwise the provider's
 * status events already moved the call record.
 */
export async function completeAiCall(organizationId: string, jobId: string, analysis: AiCallAnalysis, options: {now?: Date; callStatus?: CallStatus | null} = {}): Promise<CompleteResult> {
  const now = options.now ?? new Date();
  const state = await worker(dc => sdk.aiCallOutcomeState(dc, {organizationId, id: jobId}));
  const job = state.job;
  if (!job || !job.lead) return {recorded: false, reason: "NOT_FOUND"};
  if (job.status !== "CALLING") return {recorded: false, reason: "NOT_CALLING"};
  const actorUid = state.settings?.updatedByUid;
  if (!actorUid) return {recorded: false, reason: "NO_ACTOR"};
  const rules = rulesFrom(state.communication);
  const lead = job.lead;
  const plan = planOutcome({
    now, analysis, attempt: job.attempt, rules,
    settings: {maxAttempts: state.settings?.maxAttempts ?? 1, retryDelayMinutes: state.settings?.retryDelayMinutes ?? 60},
    lead: {
      transactionType: lead.transactionType, preferredLocation: lead.preferredLocation ?? null, propertyType: lead.propertyType ?? null,
      bedroomPreference: lead.bedroomPreference ?? null, budgetMin: lead.budgetMin ?? null, budgetMax: lead.budgetMax ?? null,
    },
  });
  const fill = plan.requirements?.fill ?? {};
  const suggestions = (plan.requirements?.suggestions ?? []).slice(0, SLOT_COUNT);
  const slot = (index: number) => {
    const item = suggestions[index] as {field: LeadRequirementField; currentValue: string | null; suggestedValue: string} | undefined;
    return {on: Boolean(item), field: item?.field ?? "", current: item?.currentValue?.slice(0, 500) ?? null, value: item?.suggestedValue.slice(0, 500) ?? ""};
  };
  const [s1, s2, s3, s4, s5, s6] = Array.from({length: SLOT_COUNT}, (_, index) => slot(index));
  const number = job.counterpartyNumber ?? "";
  const hasSuppression = Boolean(plan.suppression && number);
  const requirementsJson = Object.keys(analysis.requirements).length ? JSON.stringify(analysis.requirements).slice(0, 4000) : null;
  const appliedFields = Object.keys(fill).join(",") || null;

  await worker(dc => sdk.completeAiCallJob(dc, {
    organizationId, id: jobId, outcome: sdk.AiCallOutcome[plan.outcome], callbackAt: plan.callbackAt?.toISOString() ?? null,
    requirementsJson, appliedFields, summary: analysis.summary, durationSeconds: analysis.durationSeconds, note: plan.note, actorUid,
    fillLocation: fill.preferredLocation !== undefined, location: fill.preferredLocation ?? null,
    fillPropertyType: fill.propertyType !== undefined, propertyType: fill.propertyType ?? null,
    fillBedrooms: fill.bedroomPreference !== undefined, bedrooms: fill.bedroomPreference ?? null,
    fillBudgetMin: fill.budgetMin !== undefined, budgetMin: fill.budgetMin ?? null,
    fillBudgetMax: fill.budgetMax !== undefined, budgetMax: fill.budgetMax ?? null,
    s1: s1.on, s1Field: s1.field, s1Current: s1.current, s1Value: s1.value,
    s2: s2.on, s2Field: s2.field, s2Current: s2.current, s2Value: s2.value,
    s3: s3.on, s3Field: s3.field, s3Current: s3.current, s3Value: s3.value,
    s4: s4.on, s4Field: s4.field, s4Current: s4.current, s4Value: s4.value,
    s5: s5.on, s5Field: s5.field, s5Current: s5.current, s5Value: s5.value,
    s6: s6.on, s6Field: s6.field, s6Current: s6.current, s6Value: s6.value,
    hasFollowUp: plan.followUp !== null, followUpId: stableUuid("ai-call-follow-up", organizationId, jobId),
    followUpTitle: (plan.followUp?.title ?? "AI call").slice(0, 500), followUpAt: (plan.followUp?.dueAt ?? now).toISOString(),
    notificationId: stableUuid("ai-call-notification", organizationId, jobId),
    notificationTitle: plan.notification.title.slice(0, 160), notificationBody: plan.notification.body.slice(0, 500),
    hasSuppression, suppressionId: stableUuid("ai-call-suppression", organizationId, jobId), suppressionNumber: number,
    suppressionScope: sdk.CommunicationSuppressionScope[plan.suppression?.scope ?? "ALL"], suppressionReason: sdk.CommunicationSuppressionReason[plan.suppression?.reason ?? "OPT_OUT"],
    hasRetry: plan.retryAt !== null, retryId: stableUuid("ai-call-job", organizationId, job.leadId, job.attempt + 1), retryAt: (plan.retryAt ?? now).toISOString(),
    setCallStatus: Boolean(options.callStatus), callStatus: sdk.CallStatus[options.callStatus ?? "COMPLETED"],
  }));
  return {recorded: true, outcome: plan.outcome};
}
