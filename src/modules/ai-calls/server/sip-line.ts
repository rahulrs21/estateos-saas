import "server-only";

import { randomUUID } from "node:crypto";
import { enforceRateLimit } from "@/lib/rate-limit/server";
import { ADAPTERS } from "@/modules/communications/providers";
import { ProviderRequestError } from "@/modules/communications/providers/types";
import { asMember, isAdministrator, sdk, type Context } from "@/modules/communications/server/data";
import { readProviderSecret } from "@/modules/communications/server/providers";
import { parseInput } from "@/modules/communications/server/validation";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { settingsFrom } from "../model";
import { spokenAgencyName } from "../opening";
import { sipLineFailure, sipLineSchema } from "../sip-line";
import { getAiCallSettingsView } from "./settings";

/*
 * "Connect your UAE line" (src/modules/ai-calls/sip-line.ts): one form for owners and
 * administrators. EstateOS connects the company's SIP line to its Retell agent, then creates,
 * confirms and activates the company line and makes it the AI calling line. The SIP password
 * goes to Retell only; it is never stored, logged or returned.
 */

const CONNECT_RULE = {scope: "ai_calls.sip_line", limit: 10, windowSeconds: 60 * 60};

type Line = {id: string; phoneNumber: string; providerConnectionId?: string | null; assignedMembershipId?: string | null; linePurpose: string; displayName?: string | null; status: string; registrationConfirmedAt?: string | null; revision: number};

const same = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b) && canonicalUuid(a!) === canonicalUuid(b!);

export async function connectSipLine(context: Context, body: unknown) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can connect a calling line.");
  const input = parseInput(sipLineSchema, body);
  const organizationId = context.organizationId;
  await enforceRateLimit([{rule: CONNECT_RULE, subject: organizationId}], "Too many connection attempts. Try again in an hour.");

  const [settingsData, providers] = await Promise.all([
    asMember(context, "GetAiCallSettings", (dc, options) => sdk.getAiCallSettings(dc, {organizationId}, options)),
    asMember(context, "ListCommunicationProviders", (dc, options) => sdk.listCommunicationProviders(dc, {organizationId}, options)),
  ]);
  const settings = settingsFrom(settingsData.settings);
  const adminMembershipId = settingsData.admin?.id ? canonicalUuid(settingsData.admin.id) : null;
  if (!adminMembershipId) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can connect a calling line.");

  // The company's verified Retell connection: the one AI calling uses, else the only verified one.
  const verified = settingsData.connections.filter(item => item.connectionStatus === "VERIFIED" && Boolean(readProviderSecret(item.secretRef)) && Boolean(item.externalAccountId));
  const connection = verified.find(item => same(item.id, settings.providerConnectionId)) ?? (verified.length === 1 ? verified[0] : null);
  if (!connection) {
    throw new WorkspaceError("CONFLICT", 409, verified.length > 1
      ? "Choose the AI calling connection under Settings first, then connect the line."
      : "AI calling is not set up for your company yet. Contact EstateOS support to switch it on, then connect your line.");
  }
  const connectionId = canonicalUuid(connection.id);
  const existing = (providers.lines as Line[]).find(line => line.phoneNumber === input.phoneNumber) ?? null;
  if (existing && !same(existing.providerConnectionId, connectionId)) {
    throw new WorkspaceError("CONFLICT", 409, "This number is already a company line on another connection. Disable it under Providers and lines first.");
  }

  // 1. The line in Retell, with the company's agent. The password only travels in this request.
  const secret = readProviderSecret(connection.secretRef)!;
  let created = false;
  try {
    ({created} = await ADAPTERS.RETELL.connectSipLine!({externalAccountId: connection.externalAccountId ?? null}, secret, {
      phoneNumber: input.phoneNumber, sipServer: input.sipServer, username: input.username, password: input.password, transport: input.transport,
      nickname: `EstateOS · ${spokenAgencyName(context.organization?.name) || "company line"}`,
    }));
  } catch (error) {
    const failure = sipLineFailure(error instanceof ProviderRequestError ? error.status : undefined, error instanceof Error ? error.message : "", input.password);
    console.warn(JSON.stringify({event: "ai_calls.sip_line_failed", organizationId, reason: failure.reason, status: error instanceof ProviderRequestError ? error.status ?? null : null}));
    throw new WorkspaceError(failure.reason === "UNAVAILABLE" ? "SERVICE_UNAVAILABLE" : "VALIDATION_ERROR", failure.reason === "UNAVAILABLE" ? 503 : 400, failure.message);
  }

  // 2. The company line: created (or reused), assigned, confirmed as registered, active, and chosen for AI calls.
  try {
    const lineId = await ensureActiveLine(context, existing, {connectionId, phoneNumber: input.phoneNumber, adminMembershipId});
    await asMember(context, "SaveAiCallSettings", (dc, options) => sdk.saveAiCallSettings(dc, {
      organizationId, create: settings.revision === 0, expectedRevision: settings.revision,
      enabled: settings.enabled, delayMinutes: settings.delayMinutes, maxAttempts: settings.maxAttempts, retryDelayMinutes: settings.retryDelayMinutes,
      leadSourceIds: settings.leadSourceIds.join(","), membershipIds: settings.membershipIds.join(","), dailyCallCap: settings.dailyCallCap, monthlyMinuteCap: settings.monthlyMinuteCap,
      disclosureText: settings.disclosureText, hasConnection: true, providerConnectionId: connectionId, hasLine: true, phoneLineId: lineId,
    }, options));
    const view = await getAiCallSettingsView(context);
    return {...view, connected: {lineId, phoneNumber: input.phoneNumber, reconnected: !created}};
  } catch (error) {
    // A fresh Retell line without its company line would place calls nobody can see: undo it.
    if (created) {
      await ADAPTERS.RETELL.removeNumber!(secret, input.phoneNumber).catch(() => {
        console.warn(JSON.stringify({event: "ai_calls.sip_line_undo_failed", organizationId}));
      });
    }
    throw error;
  }
}

/** The company line for the number, ready for AI calls: assigned to an active admin, registration confirmed, active. */
async function ensureActiveLine(context: Context, existing: Line | null, line: {connectionId: string; phoneNumber: string; adminMembershipId: string}) {
  const organizationId = context.organizationId;
  let id = existing ? canonicalUuid(existing.id) : randomUUID();
  let revision = existing?.revision ?? 1;
  if (!existing) {
    await asMember(context, "CreateCommunicationPhoneLine", (dc, options) => sdk.createCommunicationPhoneLine(dc, {
      organizationId, id, providerConnectionId: line.connectionId, phoneNumber: line.phoneNumber, displayName: "UAE line (SIP)",
      hasAssignee: true, assignedMembershipId: line.adminMembershipId, forwardToNumber: null, linePurpose: sdk.PhoneLinePurpose.VOICE_ASSISTANT,
    }, options));
  } else if (!existing.assignedMembershipId || existing.linePurpose !== "VOICE_ASSISTANT") {
    // AI calls need a voice assistant line with an assigned member; an existing assignee is kept.
    const assignee = existing.assignedMembershipId ? canonicalUuid(existing.assignedMembershipId) : line.adminMembershipId;
    await asMember(context, "UpdateCommunicationPhoneLine", (dc, options) => sdk.updateCommunicationPhoneLine(dc, {
      organizationId, id, expectedRevision: revision, displayName: existing.displayName || "UAE line (SIP)", hasAssignee: true, assignedMembershipId: assignee,
      forwardToNumber: null, linePurpose: sdk.PhoneLinePurpose.VOICE_ASSISTANT,
    }, options));
    revision += 1;
  }
  if (!existing?.registrationConfirmedAt) {
    await asMember(context, "ConfirmPhoneLineRegistration", (dc, options) => sdk.confirmPhoneLineRegistration(dc, {organizationId, id, expectedRevision: revision}, options));
    revision += 1;
  }
  if (existing?.status !== "ACTIVE") {
    await asMember(context, "SetPhoneLineActive", (dc, options) => sdk.setPhoneLineActive(dc, {organizationId, id, expectedRevision: revision, active: true}, options));
  }
  id = canonicalUuid(id);
  return id;
}
