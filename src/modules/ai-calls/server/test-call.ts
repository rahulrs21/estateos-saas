import "server-only";

import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit/server";
import { getAppOrigin } from "@/modules/auth/server/config";
import { localMoment, rulesFrom } from "@/modules/communications/compliance";
import { parseCallingCodes } from "@/modules/communications/model";
import { destinationProblems, normalizeCallNumber } from "@/modules/communications/phone";
import { ADAPTERS } from "@/modules/communications/providers";
import { asMember, isAdministrator, sdk, type Context } from "@/modules/communications/server/data";
import { readProviderSecret } from "@/modules/communications/server/providers";
import { parseInput } from "@/modules/communications/server/validation";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { randomUUID } from "node:crypto";
import { settingsFrom } from "../model";
import { worker } from "./data";
import { testResultJson, testResultView } from "./test-result";
import { namingVariables } from "../opening";

/*
 * "Test call to my phone" (docs/RETELL_SETUP.md): an OWNER or ADMIN hears the real Retell agent on a
 * number they type, before any lead is called. No lead, no call record and no lead fields are involved,
 * so it needs neither the AI calling switch nor the live statement. It does need the company's saved
 * Retell connection (VERIFIED, its secret on the server) and a voice assistant line on it, an HTTPS
 * address for Retell's result, a destination in the allowed calling codes, and stays within 5 a day.
 */

const TEST_RULE = {scope: "ai_calls.test_call", limit: 5, windowSeconds: 24 * 60 * 60};
const testSchema = z.strictObject({number: z.string().trim().min(5).max(32)});

function localNowLabel(now: Date, timeZone: string) {
  const {date, time} = localMoment(now, timeZone);
  const offset = new Intl.DateTimeFormat("en-US", {timeZone, timeZoneName: "longOffset"}).formatToParts(now).find(part => part.type === "timeZoneName")?.value ?? "GMT";
  return `${date} ${time} (${timeZone}, ${offset === "GMT" ? "GMT+00:00" : offset})`;
}

export async function placeAiTestCall(context: Context, body: unknown) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can place test calls.");
  const input = parseInput(testSchema, body);
  const number = normalizeCallNumber(input.number);
  const {organizationId} = context;
  const data = await asMember(context, "GetAiCallSettings", (dc, options) => sdk.getAiCallSettings(dc, {organizationId}, options));
  const settings = settingsFrom(data.settings);
  const connection = data.connections.find(item => canonicalUuid(item.id) === settings.providerConnectionId);
  const line = data.lines.find(item => canonicalUuid(item.id) === settings.phoneLineId);
  if (!connection || !line) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose the Retell connection and the calling line below, and save, before a test call.");
  if (connection.connectionStatus !== "VERIFIED" || !connection.externalAccountId) throw new WorkspaceError("VALIDATION_ERROR", 400, "Verify the Retell connection first (Calling settings → Providers).");
  if (line.status === "DISABLED" || (line.providerConnectionId && canonicalUuid(line.providerConnectionId) !== canonicalUuid(connection.id))) {
    throw new WorkspaceError("VALIDATION_ERROR", 400, "The calling line must be enabled and belong to the chosen Retell connection.");
  }
  const secret = readProviderSecret(connection.secretRef);
  if (!secret) throw new WorkspaceError("VALIDATION_ERROR", 400, "The Retell API key is not set on the server.");
  if (!getAppOrigin().startsWith("https://")) throw new WorkspaceError("VALIDATION_ERROR", 400, "Test calls need the hosted (HTTPS) app, so Retell can send the result back.");
  const compliance = await worker(dc => sdk.callComplianceFacts(dc, {organizationId, number: number ?? "", since: new Date().toISOString()}));
  const rules = rulesFrom(compliance.settings);
  if (!number || destinationProblems(number, parseCallingCodes(rules.allowedCallingCodes)).length) {
    throw new WorkspaceError("VALIDATION_ERROR", 400, `Enter a full international number in an allowed country (calling codes: ${rules.allowedCallingCodes}).`);
  }
  if (compliance.suppressions.some(item => item.scope === "ALL")) throw new WorkspaceError("VALIDATION_ERROR", 400, "This number is on the company's do-not-call list.");
  await enforceRateLimit([{rule: TEST_RULE, subject: organizationId}], "The company has used today's 5 test calls. Try again tomorrow.");

  const id = randomUUID();
  await asMember(context, "CreateAiCallTestCall", (dc, options) => sdk.createAiCallTestCall(dc, {organizationId, id, providerConnectionId: connection.id, toNumber: number}, options));
  const now = new Date();
  const name = (context.profile.displayName ?? "").split(/\s+/)[0]?.slice(0, 60) ?? "";
  try {
    const {providerCallId} = await ADAPTERS.RETELL.placeAiCall!({externalAccountId: connection.externalAccountId}, secret, {
      from: line.phoneNumber, to: number,
      metadata: {organizationId, jobId: id, callRecordId: ""},
      dynamicVariables: {
        first_name: name, project_name: "", property_interest: "",
        ...namingVariables({now, timeZone: rules.timeZone, organizationName: context.organization?.name, clientFirstName: name, agentFirstName: name, openingLine: settings.disclosureText}),
        current_time_local: localNowLabel(now, rules.timeZone), calling_hours: `${rules.callingWindowStart}-${rules.callingWindowEnd}`,
        known_location: "", known_property_type: "", known_bedrooms: "", known_budget: "",
      },
    });
    await worker(dc => sdk.setAiCallTestProviderCall(dc, {organizationId, id, providerCallId}));
  } catch (error) {
    const detail = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 200) : "";
    console.warn(JSON.stringify({event: "ai_calls.test_call_failed", organizationId, name: error instanceof Error ? error.name : typeof error}));
    await worker(dc => sdk.failAiCallTestCall(dc, {organizationId, id, errorCode: "PROVIDER_REJECTED"}));
    throw new WorkspaceError("CONFLICT", 409, `Retell could not start the call.${detail ? ` Retell said: ${detail}` : ""}`);
  }
  return {id, placed: true};
}

const CHECK_RULE = {scope: "ai_calls.check_call", limit: 30, windowSeconds: 24 * 60 * 60};
const checkSchema = z.strictObject({callId: z.string().trim().regex(/^[A-Za-z0-9_-]{6,80}$/, "Paste the call ID from Retell's Call History (it starts with call_).")});

/**
 * "Check a Retell test call": reads one finished call of the company's own Retell agent (for example a test
 * call in the Retell dashboard) and shows what EstateOS would record from it. Nothing is saved, no lead is
 * touched and no call is placed; only the post-call fields are read, never the transcript.
 */
export async function checkRetellCall(context: Context, body: unknown) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can check Retell calls.");
  const input = parseInput(checkSchema, body);
  const data = await asMember(context, "GetAiCallSettings", (dc, options) => sdk.getAiCallSettings(dc, {organizationId: context.organizationId}, options));
  const settings = settingsFrom(data.settings);
  const connection = data.connections.find(item => canonicalUuid(item.id) === settings.providerConnectionId);
  if (!connection?.externalAccountId) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose the Retell connection below and save first.");
  const secret = readProviderSecret(connection.secretRef);
  if (!secret) throw new WorkspaceError("VALIDATION_ERROR", 400, "The Retell API key is not set on the server.");
  await enforceRateLimit([{rule: CHECK_RULE, subject: context.organizationId}], "Too many checks today. Try again tomorrow.");
  const call = await ADAPTERS.RETELL.readAiCallAnalysis!({externalAccountId: connection.externalAccountId}, secret, input.callId);
  if (!call) throw new WorkspaceError("NOT_FOUND", 404, "Retell has no call with this ID for your EstateOS agent. Check the ID and that the call used this agent.");
  const result = testResultView(testResultJson(call.analysis));
  const analysed = Boolean((call.analysis.custom_analysis_data as Record<string, unknown> | undefined) && Object.keys(call.analysis.custom_analysis_data as Record<string, unknown>).length);
  return {callId: input.callId, callType: call.callType, analysed, result};
}
