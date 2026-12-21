import "server-only";

import { randomUUID } from "node:crypto";
import { stableUuid } from "@/modules/automations/ids";
import { getAppOrigin } from "@/modules/auth/server/config";
import { localMoment, rulesFrom, type CommunicationRules } from "@/modules/communications/compliance";
import { devToolsEnabled } from "@/modules/communications/dev/guard";
import { normalizeCallNumber } from "@/modules/communications/phone";
import { ADAPTERS } from "@/modules/communications/providers";
import { sdk } from "@/modules/communications/server/data";
import { readProviderSecret } from "@/modules/communications/server/providers";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { analysisFromProvider } from "../analysis";
import { decideAiCall, type AiCallFacts } from "../eligibility";
import { namingVariables } from "../opening";
import { AI_CALL_LIMITS, isLiveAttested, settingsFrom, type AiCallSettings } from "../model";
import { firstAttemptDue } from "../schedule";
import { AiCallDbError, worker } from "./data";
import { completeAiCall } from "./outcomes";

/*
 * The AI calling worker (docs/AI_CALLING_AGENT_PLAN.md#the-flow), run by the automation
 * worker tick. For each company with AI calling on:
 * 1. new leads nobody responded to within the delay get one job (unique per lead and attempt);
 * 2. due jobs are claimed with compare-and-set and a lease, checked again, and then deferred
 *    to the next calling time, skipped with a reason, or called.
 * The call record is created in the same transaction that re-checks the lead (StartAiCallJob),
 * before anything is dialled, so a person who responds first always wins.
 */

export interface AiCallTickResult {organizations: number; created: number; called: number; skipped: number; deferred: number; errors: string[]}

const log = (event: string, detail: Record<string, unknown>) => console.warn(JSON.stringify({event: `ai_calls.${event}`, ...detail}));
const DAY_MS = 24 * 60 * 60 * 1000;
const COMPLIANCE_WINDOW_MS = 8 * DAY_MS;
/** A real call's result normally arrives within minutes of hanging up; after this the job is closed without it. */
const STALE_CALL_MS = 30 * 60 * 1000;

/** Midnight in the company timezone, as an instant. */
function startOfLocalDay(now: Date, timeZone: string) {
  const {time} = localMoment(now, timeZone);
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(Math.floor((now.getTime() - (hours * 60 + minutes) * 60_000) / 60_000) * 60_000);
}

/** The first of the month in the company timezone, as an instant (approximate by a day at most; used only for the minute cap). */
function startOfLocalMonth(now: Date, timeZone: string) {
  const {date} = localMoment(now, timeZone);
  const day = Number(date.slice(8, 10));
  return new Date(startOfLocalDay(now, timeZone).getTime() - (day - 1) * DAY_MS);
}

/** "2026-12-01 11:00 (Asia/Dubai, GMT+04:00)": the agent's prompt resolves "tomorrow at four" against it. */
function localNowLabel(now: Date, timeZone: string) {
  const {date, time} = localMoment(now, timeZone);
  const offset = new Intl.DateTimeFormat("en-US", {timeZone, timeZoneName: "longOffset"}).formatToParts(now).find(part => part.type === "timeZoneName")?.value ?? "GMT";
  return `${date} ${time} (${timeZone}, ${offset === "GMT" ? "GMT+00:00" : offset})`;
}

type WorkerState = Awaited<ReturnType<typeof sdk.aiCallWorkerState>>["data"];
type Connection = NonNullable<NonNullable<WorkerState["settings"]>["providerConnection"]>;
type Line = NonNullable<NonNullable<WorkerState["settings"]>["phoneLine"]>;

/** LIVE only when every condition for a real call holds; SIMULATED in local development; otherwise null. */
function callMode(settings: AiCallSettings, connection: Connection | null | undefined, line: Line | null | undefined) {
  const origin = getAppOrigin();
  const live = Boolean(connection && line)
    && connection!.providerType === "RETELL" && connection!.connectionStatus === "VERIFIED" && Boolean(readProviderSecret(connection!.secretRef)) && Boolean(connection!.externalAccountId)
    && line!.status === "ACTIVE" && Boolean(line!.registrationConfirmedAt) && line!.linePurpose === "VOICE_ASSISTANT" && canonicalUuid(line!.providerConnectionId ?? "") === canonicalUuid(connection!.id)
    && isLiveAttested(settings) && origin.startsWith("https://");
  if (live) return "LIVE" as const;
  return devToolsEnabled() ? "SIMULATED" as const : null;
}

export async function runAiCallTick(options: {now?: () => Date; budgetMs?: number; maxOrganizations?: number} = {}): Promise<AiCallTickResult> {
  const clock = options.now ?? (() => new Date());
  const started = Date.now();
  const budget = options.budgetMs ?? 15_000;
  const result: AiCallTickResult = {organizations: 0, created: 0, called: 0, skipped: 0, deferred: 0, errors: []};
  const {settings} = await worker(dc => sdk.listAiCallOrganizations(dc));
  for (const row of settings.slice(0, options.maxOrganizations ?? 50)) {
    if (Date.now() - started > budget) break;
    const organizationId = canonicalUuid(row.organizationId);
    try {
      await processOrganization(organizationId, clock, result, () => Date.now() - started > budget);
      result.organizations += 1;
    } catch (error) {
      result.errors.push(`${organizationId}: ${error instanceof Error ? error.message.slice(0, 200) : "UNKNOWN"}`);
    }
  }
  return result;
}

async function readState(organizationId: string, now: Date, delayMinutes: number, timeZone: string) {
  return worker(dc => sdk.aiCallWorkerState(dc, {
    organizationId, now: now.toISOString(),
    createdFrom: new Date(now.getTime() - AI_CALL_LIMITS.maxLeadAgeHours * 60 * 60 * 1000).toISOString(),
    createdTo: new Date(now.getTime() - delayMinutes * 60_000).toISOString(),
    dayStart: startOfLocalDay(now, timeZone).toISOString(), monthStart: startOfLocalMonth(now, timeZone).toISOString(),
    staleBefore: new Date(now.getTime() - STALE_CALL_MS).toISOString(),
  }));
}

async function processOrganization(organizationId: string, clock: () => Date, result: AiCallTickResult, outOfTime: () => boolean) {
  // The delay and timezone decide which leads are due, so read the settings first.
  let state = await readState(organizationId, clock(), 30, "Asia/Dubai");
  if (!state.settings?.enabled) return;
  const settings = settingsFrom(state.settings);
  const rules = rulesFrom(state.communication);
  state = await readState(organizationId, clock(), settings.delayMinutes, rules.timeZone);
  if (!state.settings?.enabled) return;

  for (const lead of state.dueLeads) {
    const dueAt = firstAttemptDue(new Date(lead.createdAt), settings.delayMinutes, rules) ?? clock();
    try {
      await worker(dc => sdk.createAiCallJob(dc, {organizationId, id: stableUuid("ai-call-job", organizationId, canonicalUuid(lead.id), 1), leadId: lead.id, attempt: 1, dueAt: dueAt.toISOString()}));
      result.created += 1;
    } catch (error) {
      if (!(error instanceof AiCallDbError && error.duplicate)) throw error;
    }
  }
  if (state.dueLeads.length) state = await readState(organizationId, clock(), settings.delayMinutes, rules.timeZone);

  for (const stale of state.staleCalls) {
    // Without the provider's result EstateOS cannot know what was said: the agent is asked to call.
    log("result_missing", {organizationId, jobId: canonicalUuid(stale.id)});
    await completeAiCall(organizationId, canonicalUuid(stale.id), {...analysisFromProvider({call_status: "ended"}), summary: "The AI call's result did not arrive from the provider."}, {now: clock()});
  }

  for (const job of state.dueJobs) {
    if (outOfTime()) break;
    try {
      await runJob(organizationId, canonicalUuid(job.id), state, settings, rules, clock, result);
    } catch (error) {
      result.errors.push(`${organizationId}/${canonicalUuid(job.id)}: ${error instanceof Error ? error.message.slice(0, 200) : "UNKNOWN"}`);
    }
  }
}

async function runJob(organizationId: string, jobId: string, state: WorkerState, settings: AiCallSettings, rules: CommunicationRules, clock: () => Date, result: AiCallTickResult,
  options: {ignoreHoursWhenSimulated?: boolean} = {}) {
  const now = clock();
  const claimToken = randomUUID();
  try {
    await worker(dc => sdk.claimAiCallJob(dc, {organizationId, id: jobId, claimToken, now: now.toISOString(), leaseUntil: new Date(now.getTime() + AI_CALL_LIMITS.leaseSeconds * 1000).toISOString()}));
  } catch (error) {
    if (error instanceof AiCallDbError && error.token === "AI_CALL_JOB_TAKEN") return;
    throw error;
  }
  const actorUid = state.settings?.updatedByUid ?? null;
  const facts = await worker(dc => sdk.aiCallJobFacts(dc, {organizationId, id: jobId, since: new Date(now.getTime() - DAY_MS).toISOString()}));
  const lead = facts.job?.lead;
  const skip = async (reason: string) => {
    if (!actorUid) return;
    await worker(dc => sdk.skipAiCallJob(dc, {organizationId, id: jobId, claimToken, reason, actorUid}));
    result.skipped += 1;
  };
  if (!lead) return;
  if (!actorUid) { log("no_actor", {organizationId}); return; }

  const number = normalizeCallNumber(lead.contact?.normalizedPhone ?? lead.contact?.normalizedAlternatePhone ?? lead.phone ?? null);
  const compliance = await worker(dc => sdk.callComplianceFacts(dc, {organizationId, number: number ?? "", since: new Date(now.getTime() - COMPLIANCE_WINDOW_MS).toISOString()}));
  const connection = state.settings?.providerConnection ?? null;
  const line = state.settings?.phoneLine ?? null;
  const mode = callMode(settings, connection, line);
  const aiFacts: AiCallFacts = {
    now, settings, rules, mode,
    lead: {createdAt: lead.createdAt, status: lead.status, archived: Boolean(lead.archivedAt), firstResponseAt: lead.firstResponseAt ?? null,
      assignedMembershipId: lead.assignedMembershipId ? canonicalUuid(lead.assignedMembershipId) : null, sourceId: lead.sourceId ? canonicalUuid(lead.sourceId) : null, number},
    suppressions: compliance.suppressions.map(item => ({scope: item.scope as "ALL" | "MARKETING", reason: item.reason as "OPT_OUT", createdAt: item.createdAt})),
    priorCalls: compliance.calls.map(call => ({id: call.id, startedAt: call.startedAt, direction: call.direction as "OUTBOUND", callType: call.callType as "SERVICE", callStatus: call.callStatus as "COMPLETED", answeredAt: call.answeredAt ?? null})),
    aiCallsToday: state.today[0]?.count ?? 0,
    aiMinutesThisMonth: Math.floor((state.month[0]?.seconds ?? 0) / 60),
    recentAiCallsToNumber: facts.recent.filter(row => row.counterpartyNumber === number && canonicalUuid(row.leadId) !== canonicalUuid(lead.id)).length,
  };
  const decided = decideAiCall(aiFacts);
  // Development only: "Start simulated call now" skips the calling-hours wait, never for a real call.
  const decision = decided.action === "DEFER" && options.ignoreHoursWhenSimulated && mode === "SIMULATED" ? {action: "CALL" as const, mode: "SIMULATED" as const} : decided;
  if (decision.action === "SKIP") return skip(decision.reason);
  if (decision.action === "DEFER") {
    await worker(dc => sdk.deferAiCallJob(dc, {organizationId, id: jobId, claimToken, dueAt: decision.until.toISOString()}));
    result.deferred += 1;
    return;
  }

  const callId = stableUuid("ai-call-record", organizationId, jobId);
  const live = decision.mode === "LIVE";
  try {
    await worker(dc => sdk.startAiCallJob(dc, {organizationId, id: jobId, claimToken, callId, number: number!, simulated: !live,
      providerConnectionId: live ? connection!.id : null, phoneLineId: live ? line!.id : null, callerNumber: live ? line!.phoneNumber : null, actorUid}));
  } catch (error) {
    // Someone responded between the check and the start: the transaction refused, nothing was created.
    if (error instanceof AiCallDbError && error.token === "AI_CALL_LEAD_RESPONDED") return skip("RESPONDED");
    throw error;
  }
  result.called += 1;
  // Simulated calls wait for the developer to choose an outcome on the lead (docs/AI_CALLING_AGENT_PLAN.md#testing).
  if (!live) return;

  try {
    const agentName = lead.assignedMembership?.userProfile?.displayName ?? "";
    const clientFirstName = (lead.contact?.fullName ?? lead.fullName).split(/\s+/)[0]?.slice(0, 60) ?? "";
    const {providerCallId} = await ADAPTERS.RETELL.placeAiCall!({externalAccountId: connection!.externalAccountId ?? null}, readProviderSecret(connection!.secretRef)!, {
      from: line!.phoneNumber, to: number!,
      metadata: {organizationId, jobId, callRecordId: callId},
      dynamicVariables: {
        first_name: clientFirstName,
        ...namingVariables({now, timeZone: rules.timeZone, organizationName: state.organization?.name, clientFirstName, agentFirstName: agentName.split(/\s+/)[0]?.slice(0, 60) ?? "", openingLine: settings.disclosureText}),
        project_name: lead.project?.projectName?.slice(0, 120) ?? "",
        property_interest: lead.propertyInterest?.slice(0, 200) ?? "",
        current_time_local: localNowLabel(now, rules.timeZone),
        calling_hours: `${rules.callingWindowStart}-${rules.callingWindowEnd}`,
        known_location: lead.preferredLocation ?? "", known_property_type: lead.propertyType ?? "", known_bedrooms: lead.bedroomPreference ?? "",
        known_budget: lead.budgetMin || lead.budgetMax ? `${lead.budgetMin ?? ""}-${lead.budgetMax ?? ""} AED` : "",
      },
    });
    await worker(dc => sdk.setProviderCallId(dc, {organizationId, id: callId, providerCallId}));
  } catch (error) {
    log("place_failed", {organizationId, jobId, name: error instanceof Error ? error.name : typeof error});
    // Nothing was dialled: the job ends FAILED and the agent gets a follow-up to call.
    await completeAiCall(organizationId, jobId, {...analysisFromProvider({call_status: "not_connected", disconnection_reason: "dial_failed"})}, {now, callStatus: "FAILED"});
  }
}

/**
 * Development only (the caller checks devToolsEnabled): runs a lead's AI call now with the simulated provider,
 * outside calling hours too, through the same checks and records as the worker. Returns what happened.
 */
export async function startSimulatedAiCallNow(organizationId: string, leadId: string, pending: {id: string; status: string} | null) {
  if (!devToolsEnabled()) throw new Error("DEV_TOOLS_OFF");
  const now = new Date();
  let state = await readState(organizationId, now, 30, "Asia/Dubai");
  if (!state.settings?.enabled) return {started: false as const, reason: "DISABLED"};
  const settings = settingsFrom(state.settings);
  const rules = rulesFrom(state.communication);
  let jobId = pending?.id ?? null;
  if (!jobId) {
    jobId = stableUuid("ai-call-job", organizationId, leadId, 1);
    try { await worker(dc => sdk.createAiCallJob(dc, {organizationId, id: jobId!, leadId, attempt: 1, dueAt: now.toISOString()})); }
    catch (error) { if (!(error instanceof AiCallDbError && error.duplicate)) throw error; }
  } else if (pending?.status === "SCHEDULED") {
    await worker(dc => sdk.expediteAiCallJob(dc, {organizationId, id: jobId!}));
  }
  state = await readState(organizationId, new Date(), settings.delayMinutes, rules.timeZone);
  const result: AiCallTickResult = {organizations: 1, created: 0, called: 0, skipped: 0, deferred: 0, errors: []};
  await runJob(organizationId, jobId, state, settings, rules, () => new Date(), result, {ignoreHoursWhenSimulated: true});
  return {started: result.called > 0, reason: result.skipped > 0 ? "SKIPPED" : result.called > 0 ? null : "NOT_DUE"};
}
