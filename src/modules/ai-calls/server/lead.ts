import "server-only";

import { z } from "zod";
import { rulesFrom } from "@/modules/communications/compliance";
import { devToolsEnabled } from "@/modules/communications/dev/guard";
import { asMember, isAdministrator, sdk, type Context } from "@/modules/communications/server/data";
import { idSchema, parseInput } from "@/modules/communications/server/validation";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { analysisFromProvider } from "../analysis";
import { AI_CALL_OUTCOMES, AI_CALL_SKIP_MESSAGES, type AiCallJobStatus, type AiCallOutcome } from "../model";
import { LEAD_REQUIREMENT_FIELDS, suggestionValue, type LeadRequirementField, type Requirements } from "../requirements";
import { firstAttemptDue } from "../schedule";
import { worker } from "./data";
import { completeAiCall, simulatedCallStatus } from "./outcomes";

/*
 * The AI call card on a lead (docs/AI_CALLING_AGENT_PLAN.md#interface): read by anyone who
 * may see the lead (GetLeadAiCall checks it), with "I'm handling this", the AI-captured
 * suggestions to accept or discard, and in local development the outcome simulator.
 */

export interface LeadAiCallView {
  enabled: boolean;
  delayMinutes: number;
  firstResponseAt: string | null;
  firstResponseKind: string | null;
  /** When the AI will call if nobody responds first (null when no call is pending). */
  callAt: string | null;
  jobs: Array<{id: string; attempt: number; status: AiCallJobStatus; dueAt: string; skipReason: string | null; outcome: AiCallOutcome | null; callbackAt: string | null;
    requirements: Requirements | null; appliedFields: string[]; summary: string | null; durationSeconds: number | null; simulated: boolean; completedAt: string | null}>;
  suggestions: Array<{id: string; field: LeadRequirementField; currentValue: string | null; suggestedValue: string}>;
  canSimulate: boolean;
}

const parseRequirements = (value: string | null | undefined): Requirements | null => {
  if (!value) return null;
  try { return JSON.parse(value) as Requirements; } catch { return null; }
};

async function readLead(context: Context, leadId: string) {
  return asMember(context, "GetLeadAiCall", (dc, options) => sdk.getLeadAiCall(dc, {organizationId: context.organizationId, leadId}, options));
}

export async function getLeadAiCall(context: Context, rawLeadId: string): Promise<LeadAiCallView> {
  const leadId = parseInput(idSchema, rawLeadId);
  const data = await readLead(context, leadId);
  const lead = data.lead!;
  const enabled = Boolean(data.settings?.enabled);
  const delayMinutes = data.settings?.delayMinutes ?? 30;
  const jobs = lead.jobs.map(job => ({
    id: canonicalUuid(job.id), attempt: job.attempt, status: job.status as AiCallJobStatus, dueAt: job.dueAt, skipReason: job.skipReason ?? null,
    outcome: (job.outcome ?? null) as AiCallOutcome | null, callbackAt: job.callbackAt ?? null, requirements: parseRequirements(job.requirementsJson),
    appliedFields: (job.appliedFields ?? "").split(",").filter(Boolean), summary: job.summary ?? null, durationSeconds: job.durationSeconds ?? null,
    simulated: job.simulated, completedAt: job.completedAt ?? null,
  }));
  let callAt: string | null = null;
  const pending = jobs.find(job => job.status === "SCHEDULED" || job.status === "CLAIMED");
  if (enabled && !lead.firstResponseAt && !lead.archivedAt && lead.status === "NEW") {
    if (pending) callAt = pending.dueAt;
    else if (!jobs.length && lead.assignedMembershipId) {
      // The lead was read with the member's access above; only the company's calling hours are read here.
      const rules = rulesFrom((await worker(dc => sdk.callComplianceFacts(dc, {organizationId: context.organizationId, number: "", since: new Date().toISOString()}))).settings);
      callAt = firstAttemptDue(new Date(lead.createdAt), delayMinutes, rules)?.toISOString() ?? null;
    }
  }
  return {
    enabled, delayMinutes, firstResponseAt: lead.firstResponseAt ?? null, firstResponseKind: lead.firstResponseKind ?? null, callAt, jobs,
    suggestions: lead.suggestions.filter(item => (LEAD_REQUIREMENT_FIELDS as string[]).includes(item.field))
      .map(item => ({id: canonicalUuid(item.id), field: item.field as LeadRequirementField, currentValue: item.currentValue ?? null, suggestedValue: item.suggestedValue})),
    canSimulate: devToolsEnabled() && isAdministrator(context),
  };
}

/** "I'm handling this": the member's response is recorded and pending AI calls stop. */
export async function markLeadHandling(context: Context, rawLeadId: string) {
  const leadId = parseInput(idSchema, rawLeadId);
  await asMember(context, "MarkLeadHandling", (dc, options) => sdk.markLeadHandling(dc, {organizationId: context.organizationId, leadId}, options));
  return getLeadAiCall(context, leadId);
}

const decideSchema = z.strictObject({suggestionId: idSchema, accept: z.boolean()});

export async function decideRequirementSuggestion(context: Context, rawLeadId: string, body: unknown) {
  const leadId = parseInput(idSchema, rawLeadId);
  const input = parseInput(decideSchema, body);
  const view = await getLeadAiCall(context, leadId);
  const suggestion = view.suggestions.find(item => item.id === input.suggestionId);
  if (!suggestion) throw new WorkspaceError("CONFLICT", 409, "This suggestion was already decided. Reload the lead.");
  const value = input.accept ? suggestionValue(suggestion.field, suggestion.suggestedValue) : null;
  if (input.accept && value === null) throw new WorkspaceError("VALIDATION_ERROR", 400, "This suggestion is no longer a valid value. Discard it and edit the lead instead.");
  const set = (field: LeadRequirementField) => input.accept && suggestion.field === field;
  await asMember(context, "DecideLeadRequirementSuggestion", (dc, options) => sdk.decideLeadRequirementSuggestion(dc, {
    organizationId: context.organizationId, id: suggestion.id, accept: input.accept, field: suggestion.field,
    setLocation: set("preferredLocation"), setPropertyType: set("propertyType"), setBedrooms: set("bedroomPreference"),
    setBudgetMin: set("budgetMin"), setBudgetMax: set("budgetMax"), setTransactionType: set("transactionType"),
    textValue: typeof value === "string" && suggestion.field !== "transactionType" ? value : null,
    numberValue: typeof value === "number" ? value : null,
    transactionType: suggestion.field === "transactionType" && typeof value === "string" ? sdk.TransactionType[value as "BUY" | "RENT" | "INVEST"] : null,
  }, options));
  return getLeadAiCall(context, leadId);
}

const simulateSchema = z.strictObject({
  jobId: idSchema,
  outcome: z.enum(AI_CALL_OUTCOMES),
  callbackAt: z.iso.datetime({offset: true}).nullable().default(null),
  callbackText: z.string().trim().max(120).nullable().default(null),
  answers: z.partialRecord(z.enum(["transaction_type", "preferred_location", "property_type", "bedrooms", "budget_text", "purpose", "timeline", "financing", "project_mentioned"]), z.string().trim().max(160)).default({}),
  summary: z.string().trim().max(500).nullable().default(null),
});

const UNREACHED_REASONS: Partial<Record<AiCallOutcome, string>> = {NO_ANSWER: "dial_no_answer", VOICEMAIL: "voicemail_reached", BUSY: "dial_busy", FAILED: "dial_failed"};

/**
 * Development only (docs/AI_CALLING_AGENT_PLAN.md#testing): finishes a SIMULATED job with a chosen result, built
 * as the provider would send it, so the same parser and outcome rules run as for a real call.
 */
export async function simulateAiCallResult(context: Context, rawLeadId: string, body: unknown) {
  if (!devToolsEnabled() || !isAdministrator(context)) throw new WorkspaceError("NOT_FOUND", 404, "Not found.");
  const leadId = parseInput(idSchema, rawLeadId);
  const input = parseInput(simulateSchema, body);
  const view = await getLeadAiCall(context, leadId);
  const job = view.jobs.find(item => item.id === input.jobId);
  if (!job || job.status !== "CALLING" || !job.simulated) throw new WorkspaceError("CONFLICT", 409, "Only a simulated AI call in progress can be given a result.");
  const reason = UNREACHED_REASONS[input.outcome];
  const spoken = !reason && input.outcome !== "WANTS_PERSON" ? input.outcome.toLowerCase() : undefined;
  const analysis = analysisFromProvider({
    call_status: input.outcome === "FAILED" ? "not_connected" : "ended", disconnection_reason: reason ?? "user_hangup", duration_ms: reason ? 0 : 95_000,
    call_summary: input.summary, custom_analysis_data: {...input.answers, outcome: spoken, callback_time: input.callbackAt, callback_time_text: input.callbackText},
  });
  await completeAiCall(context.organizationId, job.id, analysis, {callStatus: simulatedCallStatus(analysis.outcome)});
  return getLeadAiCall(context, leadId);
}

/**
 * Development only: "Start simulated call now" on a lead, so the simulator can be tried without waiting
 * for the delay or calling hours. The lead is read with the member's access first; every other check
 * (nobody responded, status NEW, an assigned agent, the do-not-call list) still applies.
 */
export async function startSimulatedCallNow(context: Context, rawLeadId: string) {
  if (!devToolsEnabled() || !isAdministrator(context)) throw new WorkspaceError("NOT_FOUND", 404, "Not found.");
  const leadId = parseInput(idSchema, rawLeadId);
  const view = await getLeadAiCall(context, leadId);
  if (!view.enabled) throw new WorkspaceError("VALIDATION_ERROR", 400, "Turn on AI calling in Calling settings first.");
  if (view.firstResponseAt) throw new WorkspaceError("CONFLICT", 409, "Someone already responded to this lead, so the AI does not call it.");
  const pending = view.jobs.find(job => job.status === "SCHEDULED" || job.status === "CLAIMED") ?? null;
  if (!pending && view.jobs.length) throw new WorkspaceError("CONFLICT", 409, "This lead already had its AI call.");
  const {startSimulatedAiCallNow} = await import("./worker");
  const outcome = await startSimulatedAiCallNow(context.organizationId, leadId, pending ? {id: pending.id, status: pending.status} : null);
  const next = await getLeadAiCall(context, leadId);
  if (!outcome.started) {
    const skipped = next.jobs[0]?.skipReason;
    throw new WorkspaceError("CONFLICT", 409, skipped ? `The AI did not call: ${AI_CALL_SKIP_MESSAGES[skipped as keyof typeof AI_CALL_SKIP_MESSAGES] ?? skipped}` : "The simulated call could not start. Reload the lead and try again.");
  }
  return next;
}
