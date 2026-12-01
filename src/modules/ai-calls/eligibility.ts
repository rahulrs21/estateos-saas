import { evaluateCall, type CommunicationRules, type PriorCall, type SuppressionFact } from "../communications/compliance";
import type { AiCallSettings, AiCallSkipReason } from "./model";
import { isTooOld, isWithinAiCallHours, nextAiCallTime } from "./schedule";

/*
 * Whether the AI may call a lead now. Checked when the job is claimed and again
 * immediately before dialling: a person who responded in the meantime always wins.
 */

export interface AiCallLeadFacts {
  createdAt: string;
  status: string;
  archived: boolean;
  firstResponseAt: string | null;
  assignedMembershipId: string | null;
  sourceId: string | null;
  /** The lead's number on record (E.164), or null. */
  number: string | null;
}

export interface AiCallFacts {
  now: Date;
  settings: AiCallSettings;
  rules: CommunicationRules;
  lead: AiCallLeadFacts;
  /** LIVE: a verified provider, line and current attestation. SIMULATED: development only. null: neither. */
  mode: "LIVE" | "SIMULATED" | null;
  suppressions: readonly SuppressionFact[];
  priorCalls: readonly PriorCall[];
  aiCallsToday: number;
  aiMinutesThisMonth: number;
  /** AI calls to the same number (any lead) in the last 24 hours, not counting this job's own lead attempts. */
  recentAiCallsToNumber: number;
}

export type AiCallDecision =
  | {action: "CALL"; mode: "LIVE" | "SIMULATED"}
  | {action: "SKIP"; reason: AiCallSkipReason}
  | {action: "DEFER"; until: Date};

/** Reasons that end the job for good (the lead is settled or the company said no). */
export function aiCallBlocker(facts: AiCallFacts): AiCallSkipReason | null {
  const {settings, lead} = facts;
  if (!settings.enabled) return "DISABLED";
  if (lead.archived) return "LEAD_ARCHIVED";
  if (lead.firstResponseAt) return "RESPONDED";
  if (lead.status !== "NEW") return "LEAD_CLOSED";
  if (!lead.assignedMembershipId) return "NO_ASSIGNEE";
  if (settings.membershipIds.length && !settings.membershipIds.includes(lead.assignedMembershipId)) return "AGENT_NOT_INCLUDED";
  if (settings.leadSourceIds.length && (!lead.sourceId || !settings.leadSourceIds.includes(lead.sourceId))) return "SOURCE_NOT_ALLOWED";
  if (isTooOld(new Date(lead.createdAt), facts.now)) return "TOO_OLD";
  if (!lead.number) return "NO_NUMBER";
  if (!facts.mode) return "NOT_LIVE";
  if (facts.recentAiCallsToNumber > 0) return "RECENTLY_CALLED";
  if (facts.aiCallsToday >= settings.dailyCallCap) return "DAILY_CAP";
  if (facts.aiMinutesThisMonth >= settings.monthlyMinuteCap) return "MINUTE_CAP";
  const issues = evaluateCall({
    direction: "OUTBOUND", callType: "FOLLOW_UP", at: facts.now, number: lead.number, rules: facts.rules,
    suppressions: facts.suppressions, priorCalls: facts.priorCalls,
  }).filter(issue => issue !== "OUTSIDE_CALLING_HOURS");
  if (issues.includes("INVALID_NUMBER")) return "NO_NUMBER";
  if (issues.length) return "COMPLIANCE";
  return null;
}

/** Call now, skip for good, or wait for the next allowed calling time. */
export function decideAiCall(facts: AiCallFacts): AiCallDecision {
  const blocker = aiCallBlocker(facts);
  if (blocker) return {action: "SKIP", reason: blocker};
  if (!isWithinAiCallHours(facts.now, facts.rules)) {
    const until = nextAiCallTime(facts.now, facts.rules);
    return until ? {action: "DEFER", until} : {action: "SKIP", reason: "COMPLIANCE"};
  }
  return {action: "CALL", mode: facts.mode!};
}
