import "server-only";

import { z } from "zod";
import { getAppOrigin } from "@/modules/auth/server/config";
import { AI_DISCLOSURE_PATTERN } from "@/modules/communications/voice";
import { asMember, isAdministrator, sdk, type Context } from "@/modules/communications/server/data";
import { readProviderSecret } from "@/modules/communications/server/providers";
import { idSchema, parseInput } from "@/modules/communications/server/validation";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { AI_CALL_LIMITS, AI_CALL_LIVE_ATTESTATION, isLiveAttested, joinIds, settingsFrom } from "../model";
import { testResultView } from "./test-result";

/*
 * AI calling settings (docs/AI_CALLING_AGENT_PLAN.md#interface). OWNER and ADMIN only; the
 * database repeats the role check, the limits and the disclosure rule (SaveAiCallSettings).
 */

const between = (limits: {min: number; max: number}) => z.number().int().min(limits.min).max(limits.max);

const settingsSchema = z.strictObject({
  expectedRevision: z.number().int().min(0),
  enabled: z.boolean(),
  delayMinutes: between(AI_CALL_LIMITS.delayMinutes),
  maxAttempts: between(AI_CALL_LIMITS.maxAttempts),
  retryDelayMinutes: between(AI_CALL_LIMITS.retryDelayMinutes),
  leadSourceIds: z.array(idSchema).max(50).default([]),
  membershipIds: z.array(idSchema).max(50).default([]),
  dailyCallCap: between(AI_CALL_LIMITS.dailyCallCap),
  monthlyMinuteCap: between(AI_CALL_LIMITS.monthlyMinuteCap),
  disclosureText: z.string().trim().min(AI_CALL_LIMITS.disclosureText.min).max(AI_CALL_LIMITS.disclosureText.max)
    .refine(value => AI_DISCLOSURE_PATTERN.test(value), {message: "The greeting must say the caller is an AI or a virtual assistant."}),
  providerConnectionId: idSchema.nullable().default(null),
  phoneLineId: idSchema.nullable().default(null),
});

function requireAdministrator(context: Context) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can change AI calling.");
}

/** What still stands between this company and real AI calls (shown on the settings page). */
export function liveReadiness(data: Awaited<ReturnType<typeof readSettings>>) {
  const settings = settingsFrom(data.settings);
  const connection = data.connections.find(item => canonicalUuid(item.id) === settings.providerConnectionId) ?? null;
  const line = data.lines.find(item => canonicalUuid(item.id) === settings.phoneLineId) ?? null;
  const reasons: string[] = [];
  if (!connection) reasons.push("Choose a Retell connection (Calling settings → Providers).");
  else {
    if (connection.connectionStatus !== "VERIFIED") reasons.push("Verify the Retell connection.");
    if (!connection.externalAccountId) reasons.push("Enter the Retell agent ID on the connection.");
    if (!readProviderSecret(connection.secretRef)) reasons.push("The connection's Retell API key is not set on the server.");
  }
  if (!line) reasons.push("Choose a voice assistant line.");
  else {
    if (line.status !== "ACTIVE" || !line.registrationConfirmedAt) reasons.push("The line must be active, with its UAE registration confirmed.");
    if (connection && line.providerConnectionId && canonicalUuid(line.providerConnectionId) !== canonicalUuid(connection.id)) reasons.push("The line belongs to a different provider connection.");
  }
  if (!isLiveAttested(settings)) reasons.push("An owner or administrator must confirm the legal review and the registered line.");
  if (!getAppOrigin().startsWith("https://")) reasons.push("Real calls need the hosted (HTTPS) app for Retell's webhooks.");
  return reasons;
}

async function readSettings(context: Context) {
  return asMember(context, "GetAiCallSettings", (dc, options) => sdk.getAiCallSettings(dc, {organizationId: context.organizationId}, options));
}

export async function getAiCallSettingsView(context: Context) {
  requireAdministrator(context);
  const data = await readSettings(context);
  const readiness = liveReadiness(data);
  return {
    settings: settingsFrom(data.settings),
    connections: data.connections.map(item => ({id: canonicalUuid(item.id), name: item.displayName, status: item.connectionStatus})),
    lines: data.lines.map(item => ({id: canonicalUuid(item.id), phoneNumber: item.phoneNumber, status: item.status, registered: Boolean(item.registrationConfirmedAt)})),
    sources: data.sources.map(item => ({id: canonicalUuid(item.id), name: item.name})),
    members: data.members.map(item => ({id: canonicalUuid(item.id), email: item.email, role: item.role})),
    jobs: data.jobs.map(job => ({id: canonicalUuid(job.id), leadId: canonicalUuid(job.leadId), leadName: job.lead.fullName, attempt: job.attempt, status: job.status, dueAt: job.dueAt,
      skipReason: job.skipReason ?? null, outcome: job.outcome ?? null, simulated: job.simulated, durationSeconds: job.durationSeconds ?? null, completedAt: job.completedAt ?? null, createdAt: job.createdAt})),
    tests: data.tests.map(test => ({id: canonicalUuid(test.id), toNumber: test.toNumber, status: test.status, errorCode: test.errorCode ?? null, createdAt: test.createdAt,
      completedAt: test.completedAt ?? null, result: testResultView(test.resultJson)})),
    attestation: AI_CALL_LIVE_ATTESTATION,
    live: {ready: readiness.length === 0, reasons: readiness},
  };
}

export async function saveAiCallSettings(context: Context, body: unknown) {
  requireAdministrator(context);
  const input = parseInput(settingsSchema, body);
  await asMember(context, "SaveAiCallSettings", (dc, options) => sdk.saveAiCallSettings(dc, {
    organizationId: context.organizationId, create: input.expectedRevision === 0, expectedRevision: input.expectedRevision,
    enabled: input.enabled, delayMinutes: input.delayMinutes, maxAttempts: input.maxAttempts, retryDelayMinutes: input.retryDelayMinutes,
    leadSourceIds: joinIds(input.leadSourceIds), membershipIds: joinIds(input.membershipIds), dailyCallCap: input.dailyCallCap, monthlyMinuteCap: input.monthlyMinuteCap,
    disclosureText: input.disclosureText, hasConnection: input.providerConnectionId !== null, providerConnectionId: input.providerConnectionId,
    hasLine: input.phoneLineId !== null, phoneLineId: input.phoneLineId,
  }, options));
  return getAiCallSettingsView(context);
}

const liveSchema = z.strictObject({confirm: z.boolean(), version: z.literal(AI_CALL_LIVE_ATTESTATION.version)});

export async function setAiCallLiveAttestation(context: Context, body: unknown) {
  requireAdministrator(context);
  const input = parseInput(liveSchema, body);
  await asMember(context, "SetAiCallLiveAttestation", (dc, options) => sdk.setAiCallLiveAttestation(dc, {organizationId: context.organizationId, confirm: input.confirm, version: input.version}, options));
  return getAiCallSettingsView(context);
}
