import type { AiCallOutcome } from "./model";
import { requirementsFromAnalysis, type Requirements } from "./requirements";

/*
 * A finished AI call's result, from the provider's post-call analysis
 * (Retell call_analyzed: call_analysis.custom_analysis_data, field names in
 * docs/RETELL_SETUP.md). The simulated provider builds the same shape, so both
 * go through this one parser.
 */

export interface AiCallAnalysis {
  outcome: AiCallOutcome;
  /** ISO time the lead asked to be called back at (validated later against the calling hours). */
  callbackAt: string | null;
  /** The lead's own words for the callback time, kept when the time cannot be used. */
  callbackText: string | null;
  requirements: Requirements;
  summary: string | null;
  durationSeconds: number | null;
}

const NO_ANSWER = new Set(["dial_no_answer", "user_declined"]);
const FAILED = new Set([
  "dial_failed", "invalid_destination", "telephony_provider_permission_denied", "telephony_provider_unavailable", "sip_routing_error",
  "network_blocked", "marked_as_spam", "concurrency_limit_reached", "no_concurrency_fallback", "no_valid_payment", "credit_exhausted", "budget_reached", "scam_detected",
]);

const SPOKEN_OUTCOMES: Record<string, AiCallOutcome> = {
  requirements_captured: "REQUIREMENTS_CAPTURED", callback_requested: "CALLBACK_REQUESTED", not_interested: "NOT_INTERESTED",
  opted_out: "OPTED_OUT", do_not_call: "OPTED_OUT", wrong_number: "WRONG_NUMBER", wants_person: "WANTS_PERSON",
};

const text = (value: unknown, max: number) => typeof value === "string" && value.trim() ? value.replace(/\s+/g, " ").trim().slice(0, max) : null;

/** A callback time in ISO form with an explicit offset or Z; anything else is kept only as the lead's words. */
function isoTime(value: unknown) {
  const raw = text(value, 40);
  if (!raw || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(raw)) return null;
  const at = new Date(raw);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

const hasRequirements = (requirements: Requirements) => Object.keys(requirements).length > 0;

export function analysisFromProvider(payload: Record<string, unknown>): AiCallAnalysis {
  const custom = payload.custom_analysis_data && typeof payload.custom_analysis_data === "object" ? payload.custom_analysis_data as Record<string, unknown> : {};
  const reason = typeof payload.disconnection_reason === "string" ? payload.disconnection_reason : "";
  const durationMs = typeof payload.duration_ms === "number" && payload.duration_ms >= 0 ? payload.duration_ms : null;
  const requirements = requirementsFromAnalysis(custom);
  const callbackAt = isoTime(custom.callback_time);
  const callbackText = text(custom.callback_time_text, 120);
  const summary = text(custom.summary, 2000) ?? text(payload.call_summary, 2000);
  const base = {callbackAt, callbackText, requirements, summary, durationSeconds: durationMs === null ? null : Math.round(durationMs / 1000)};

  if (payload.call_status === "not_connected" || FAILED.has(reason) || (reason.startsWith("error_") && !durationMs)) return {...base, outcome: "FAILED"};
  if (NO_ANSWER.has(reason)) return {...base, outcome: "NO_ANSWER"};
  if (reason === "dial_busy") return {...base, outcome: "BUSY"};
  if (reason === "voicemail_reached" || payload.in_voicemail === true) return {...base, outcome: "VOICEMAIL"};
  // Connected, but nobody spoke (a silenced phone, a carrier filter or an empty voicemail): that is no answer, so the
  // AI tries again, never "not interested" (the 2026-12-21 call that Retell's model labelled not_interested).
  if (payload.caller_spoke === false) return {...base, outcome: "NO_ANSWER"};
  if (reason === "inactivity" && payload.caller_spoke !== true && !hasRequirements(requirements) && !callbackAt && !callbackText) return {...base, outcome: "NO_ANSWER"};

  const spoken = typeof custom.outcome === "string" ? SPOKEN_OUTCOMES[custom.outcome.trim().toLowerCase()] : undefined;
  if (spoken) return {...base, outcome: spoken};
  if (callbackAt || callbackText) return {...base, outcome: "CALLBACK_REQUESTED"};
  if (hasRequirements(requirements)) return {...base, outcome: "REQUIREMENTS_CAPTURED"};
  // Connected, but nothing usable came out of it: a person should call.
  return {...base, outcome: "WANTS_PERSON"};
}
