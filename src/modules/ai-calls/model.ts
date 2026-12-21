/*
 * AI calling agent (docs/AI_CALLING_AGENT_PLAN.md): shared types, defaults and
 * labels. Pure: used by the server, the worker, the settings form and tests.
 */

import { DEFAULT_OPENING_LINE, LEGACY_OPENING_LINE } from "./opening";

export const AI_CALL_JOB_STATUSES = ["SCHEDULED", "CLAIMED", "CALLING", "DONE", "SKIPPED", "CANCELLED", "FAILED"] as const;
export type AiCallJobStatus = (typeof AI_CALL_JOB_STATUSES)[number];

export const AI_CALL_OUTCOMES = [
  "REQUIREMENTS_CAPTURED", "CALLBACK_REQUESTED", "NOT_INTERESTED", "OPTED_OUT", "WRONG_NUMBER", "WANTS_PERSON",
  "NO_ANSWER", "VOICEMAIL", "BUSY", "FAILED",
] as const;
export type AiCallOutcome = (typeof AI_CALL_OUTCOMES)[number];

/** Outcomes where nobody spoke to the lead: one retry may follow. */
export const UNREACHED_OUTCOMES = ["NO_ANSWER", "VOICEMAIL", "BUSY"] as const satisfies readonly AiCallOutcome[];
export const isUnreached = (outcome: AiCallOutcome) => (UNREACHED_OUTCOMES as readonly string[]).includes(outcome);

export const AI_CALL_OUTCOME_LABELS: Record<AiCallOutcome, string> = {
  REQUIREMENTS_CAPTURED: "Requirements captured",
  CALLBACK_REQUESTED: "Callback requested",
  NOT_INTERESTED: "Not interested",
  OPTED_OUT: "Asked not to be called",
  WRONG_NUMBER: "Wrong number",
  WANTS_PERSON: "Needs a call from an agent",
  NO_ANSWER: "No answer",
  VOICEMAIL: "Voicemail",
  BUSY: "Line busy",
  FAILED: "Call failed",
};

export const AI_CALL_STATUS_LABELS: Record<AiCallJobStatus, string> = {
  SCHEDULED: "Scheduled", CLAIMED: "Starting", CALLING: "On the call", DONE: "Done", SKIPPED: "Not called", CANCELLED: "Cancelled", FAILED: "Failed",
};

/** Why a scheduled AI call was not placed (stored on the job, shown on the lead). */
export const AI_CALL_SKIP_REASONS = [
  "RESPONDED", "LEAD_CLOSED", "LEAD_ARCHIVED", "NO_ASSIGNEE", "DISABLED", "SOURCE_NOT_ALLOWED", "AGENT_NOT_INCLUDED",
  "NO_NUMBER", "COMPLIANCE", "DAILY_CAP", "MINUTE_CAP", "RECENTLY_CALLED", "NOT_LIVE", "TOO_OLD",
] as const;
export type AiCallSkipReason = (typeof AI_CALL_SKIP_REASONS)[number];

export const AI_CALL_SKIP_MESSAGES: Record<AiCallSkipReason, string> = {
  RESPONDED: "An agent responded first.",
  LEAD_CLOSED: "The lead is no longer new.",
  LEAD_ARCHIVED: "The lead was archived.",
  NO_ASSIGNEE: "The lead has no assigned agent.",
  DISABLED: "AI calling is turned off for the company.",
  SOURCE_NOT_ALLOWED: "AI calls are not allowed for this lead's source.",
  AGENT_NOT_INCLUDED: "AI calls do not cover the assigned agent's leads.",
  NO_NUMBER: "The lead has no valid phone number.",
  COMPLIANCE: "The calling rules do not allow this call (number, do-not-call list or limits).",
  DAILY_CAP: "The company's daily AI call limit was reached.",
  MINUTE_CAP: "The company's monthly AI call minutes were used up.",
  RECENTLY_CALLED: "This number already had an AI call in the last 24 hours.",
  NOT_LIVE: "Real AI calls are not set up yet (provider, line or live confirmation missing).",
  TOO_OLD: "The lead is more than 24 hours old.",
};

/** The statement an OWNER or ADMIN confirms before real AI calls are placed. Bump the version when the text changes. */
export const AI_CALL_LIVE_ATTESTATION = {
  version: "2026-11-30",
  text: "I confirm that a UAE legal review approved AI calls to leads about their own enquiry, including the spoken AI disclosure and the consent wording on our lead forms, and that the calling line is a UAE number registered to our company.",
} as const;

export interface AiCallSettings {
  revision: number;
  enabled: boolean;
  delayMinutes: number;
  maxAttempts: number;
  retryDelayMinutes: number;
  /** Empty means every lead source. */
  leadSourceIds: string[];
  /** Empty means every assigned agent. */
  membershipIds: string[];
  dailyCallCap: number;
  monthlyMinuteCap: number;
  disclosureText: string;
  providerConnectionId: string | null;
  phoneLineId: string | null;
  liveAttestedAt: string | null;
  liveAttestationVersion: string | null;
}

export const AI_CALL_LIMITS = {
  delayMinutes: {min: 5, max: 120},
  maxAttempts: {min: 1, max: 2},
  retryDelayMinutes: {min: 15, max: 240},
  dailyCallCap: {min: 1, max: 500},
  monthlyMinuteCap: {min: 10, max: 20000},
  disclosureText: {min: 20, max: 500},
  /** A lead older than this is never called by the AI. */
  maxLeadAgeHours: 24,
  /** A callback the lead asks for must fall within this many days. */
  callbackMaxDays: 30,
  /** Worker lease on a claimed job. */
  leaseSeconds: 120,
} as const;

export const DEFAULT_AI_CALL_SETTINGS: AiCallSettings = {
  revision: 0, enabled: false, delayMinutes: 30, maxAttempts: 2, retryDelayMinutes: 60, leadSourceIds: [], membershipIds: [],
  dailyCallCap: 20, monthlyMinuteCap: 300,
  disclosureText: DEFAULT_OPENING_LINE,
  providerConnectionId: null, phoneLineId: null, liveAttestedAt: null, liveAttestationVersion: null,
};

/** The database may return UUIDs as 32 hex characters; the rest of EstateOS uses the dashed form. */
export function canonicalId(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(normalized)) return normalized;
  return `${normalized.slice(0, 8)}-${normalized.slice(8, 12)}-${normalized.slice(12, 16)}-${normalized.slice(16, 20)}-${normalized.slice(20)}`;
}

export const splitIds = (value: string | null | undefined) => (value ?? "").split(",").map(item => item.trim()).filter(Boolean).map(canonicalId);
export const joinIds = (ids: readonly string[]) => [...new Set(ids)].join(",");

type SettingsRow = Partial<{[K in keyof AiCallSettings]: unknown}> & {leadSourceIds?: unknown; membershipIds?: unknown};

/** Settings as stored (comma-separated ID lists) to the shape the code uses; defaults when the company has none yet. */
export function settingsFrom(row: SettingsRow | null | undefined): AiCallSettings {
  if (!row) return {...DEFAULT_AI_CALL_SETTINGS};
  const pick = <K extends keyof AiCallSettings>(key: K): AiCallSettings[K] => (row[key] === undefined || row[key] === null ? DEFAULT_AI_CALL_SETTINGS[key] : row[key]) as AiCallSettings[K];
  return {
    revision: pick("revision"), enabled: pick("enabled"), delayMinutes: pick("delayMinutes"), maxAttempts: pick("maxAttempts"),
    retryDelayMinutes: pick("retryDelayMinutes"),
    leadSourceIds: Array.isArray(row.leadSourceIds) ? (row.leadSourceIds as string[]).map(canonicalId) : splitIds(row.leadSourceIds as string | null | undefined),
    membershipIds: Array.isArray(row.membershipIds) ? (row.membershipIds as string[]).map(canonicalId) : splitIds(row.membershipIds as string | null | undefined),
    // A company still on the first default text gets the newer opening (greeting, agency and client names).
    dailyCallCap: pick("dailyCallCap"), monthlyMinuteCap: pick("monthlyMinuteCap"), disclosureText: pick("disclosureText") === LEGACY_OPENING_LINE ? DEFAULT_OPENING_LINE : pick("disclosureText"),
    providerConnectionId: row.providerConnectionId ? canonicalId(row.providerConnectionId as string) : null, phoneLineId: row.phoneLineId ? canonicalId(row.phoneLineId as string) : null,
    liveAttestedAt: (row.liveAttestedAt as string | null | undefined) ?? null, liveAttestationVersion: (row.liveAttestationVersion as string | null | undefined) ?? null,
  };
}

export const isLiveAttested = (settings: Pick<AiCallSettings, "liveAttestedAt" | "liveAttestationVersion">) =>
  Boolean(settings.liveAttestedAt) && settings.liveAttestationVersion === AI_CALL_LIVE_ATTESTATION.version;

/** What the server knows about the setup, reduced to plain facts (no secrets). */
export interface AiCallSetupFacts {
  connection: {verified: boolean; hasAgentId: boolean; hasApiKey: boolean} | null;
  line: {activeAndConfirmed: boolean; sameConnection: boolean} | null;
  attested: boolean;
  https: boolean;
}

export interface AiCallSetupStep { key: string; label: string; done: boolean; hint: string | null }

/**
 * The steps to real AI calls, in the order they are done, each ticked or not
 * (shown as a checklist on the AI calling settings page). Real calls start only
 * when every step is done; the worker checks the same conditions again.
 */
export function aiCallSetupSteps(facts: AiCallSetupFacts): AiCallSetupStep[] {
  const {connection, line} = facts;
  return [
    {key: "connection", label: "Retell connection added and verified", done: Boolean(connection?.verified),
      hint: connection ? "Verify it under Providers." : "Add it under Providers, then choose it above."},
    {key: "agent", label: "Retell agent ID entered on the connection", done: Boolean(connection?.hasAgentId), hint: null},
    {key: "apiKey", label: "Retell API key set on the server", done: Boolean(connection?.hasApiKey), hint: "Stored as an App Hosting secret."},
    {key: "line", label: "Calling line chosen, active and confirmed", done: Boolean(line?.activeAndConfirmed && line.sameConnection),
      hint: !line ? "Add the number under Lines with purpose Voice assistant, then choose it above."
        : !line.sameConnection ? "Link the line to this Retell connection under Lines." : "Make it active and confirm its registration under Lines."},
    {key: "attested", label: "Legal review statement confirmed", done: facts.attested, hint: "An owner or administrator confirms it below."},
    {key: "https", label: "Hosted app (HTTPS) for Retell's updates", done: facts.https, hint: "Real calls work on staging or production, not on a local computer."},
  ];
}
