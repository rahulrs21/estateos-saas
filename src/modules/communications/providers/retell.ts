import { Retell, verify } from "retell-sdk";
import type { CallStatus } from "../model";
import { normalizeCallNumber } from "../phone";
import { retellSipLineRequest } from "../../ai-calls/sip-line";
import { ProviderNotSupportedError, ProviderRequestError, WebhookPayloadError, type AiCallRequest, type ProviderCallEvent, type SipLineRequest, type TelephonyAdapter } from "./types";

/*
 * Retell AI (docs/TELEPHONY_PROVIDERS.md#retell). A voice agent platform, never
 * used to place agents' own calls (outboundCalls stays false). Its one outgoing
 * use is the AI calling agent (docs/AI_CALLING_AGENT_PLAN.md): placeAiCall rings
 * a lead nobody responded to, behind that module's own gate. Webhooks carry
 * X-Retell-Signature (v=<ms>,d=<hex HMAC-SHA256 of raw body + timestamp>),
 * verified with the SDK's verify(), which also rejects timestamps more than
 * five minutes away (replays). The secret is a Retell API key with webhook
 * access.
 */

const AGENT_ID = /^[A-Za-z0-9_-]{6,80}$/;
const EVENTS = ["call_started", "call_ended", "call_analyzed", "transcript_updated"] as const;
type RetellEvent = (typeof EVENTS)[number];

/** How a call ended (Retell's disconnection_reason) as an EstateOS connection status. */
export function retellEndStatus(reason: string | undefined, answered: boolean): CallStatus {
  switch (reason) {
    case "dial_no_answer": case "voicemail_reached": case "user_declined": return "NO_ANSWER";
    case "dial_busy": return "BUSY";
    case "registered_call_timeout": case "manual_stopped": return answered ? "COMPLETED" : "CANCELLED";
    case "dial_failed": case "invalid_destination": case "telephony_provider_permission_denied": case "telephony_provider_unavailable":
    case "sip_routing_error": case "network_blocked": case "marked_as_spam": case "concurrency_limit_reached": case "no_concurrency_fallback":
    case "no_valid_payment": case "credit_exhausted": case "budget_reached": case "scam_detected": return answered ? "COMPLETED" : "FAILED";
    default: return reason?.startsWith("error_") && !answered ? "FAILED" : "COMPLETED";
  }
}

/** The parts of a call_analyzed payload the AI calling agent reads (never the transcript or recording URLs). */
/**
 * Whether the person on the line said anything, from Retell's transcript turns. Only this yes/no is
 * kept: the transcript itself is never stored. Null when Retell sent no transcript.
 */
function callerSpoke(call: Record<string, unknown>): boolean | null {
  const turns = Array.isArray(call.transcript_object) ? call.transcript_object as Array<Record<string, unknown>> : null;
  if (!turns) return null;
  return turns.some(turn => turn?.role === "user" && typeof turn.content === "string" && turn.content.trim().length > 0);
}

function retellAnalysis(call: Record<string, unknown>): Record<string, unknown> {
  const analysis = call.call_analysis && typeof call.call_analysis === "object" ? call.call_analysis as Record<string, unknown> : {};
  return {
    call_status: call.call_status ?? null, disconnection_reason: call.disconnection_reason ?? null, duration_ms: call.duration_ms ?? null, caller_spoke: callerSpoke(call),
    call_summary: analysis.call_summary ?? null, in_voicemail: analysis.in_voicemail ?? null,
    custom_analysis_data: analysis.custom_analysis_data && typeof analysis.custom_analysis_data === "object" ? analysis.custom_analysis_data : {},
    metadata: call.metadata && typeof call.metadata === "object" ? call.metadata : {},
  };
}

const iso = (ms: unknown) => typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;

export const retellAdapter: TelephonyAdapter = {
  type: "RETELL",
  label: "Retell AI (voice assistant platform)",
  capabilities: {outboundCalls: false, endCall: false, statusEvents: true, inboundEvents: true, recordingEvents: true, transcripts: true, voiceAgent: true, verifiedWebhooks: true},
  signatureHeader: "x-retell-signature",
  accountIdLabel: "Retell agent ID",
  accountIdPattern: AGENT_ID,

  async verifyWebhook(request, apiKey) {
    if (!request.signature || !apiKey) return false;
    try { return await verify(request.rawBody, apiKey, request.signature); } catch { return false; }
  },

  parseWebhook(request) {
    let body: {event?: unknown; call?: Record<string, unknown>};
    try { body = JSON.parse(request.rawBody); } catch { throw new WebhookPayloadError("The body is not JSON."); }
    const event = body?.event;
    const call = body?.call;
    if (typeof event !== "string" || !EVENTS.includes(event as RetellEvent) || !call || typeof call !== "object") throw new WebhookPayloadError("Unknown Retell event.");
    const callId = typeof call.call_id === "string" ? call.call_id : "";
    if (!/^[A-Za-z0-9_-]{6,80}$/.test(callId)) throw new WebhookPayloadError("Missing or malformed call_id.");
    if (call.call_type !== undefined && call.call_type !== "phone_call") return [];
    const started = iso(call.start_timestamp), ended = iso(call.end_timestamp);
    const answered = Boolean(started) && call.call_status !== "not_connected";
    const reason = typeof call.disconnection_reason === "string" ? call.disconnection_reason : undefined;
    const kind = event === "call_analyzed" ? "ANALYSIS" : event === "transcript_updated" ? "TRANSCRIPT" : "CALL_STATUS";
    const status: CallStatus | null = event === "call_started" ? "IN_PROGRESS"
      : event === "call_ended" ? (call.call_status === "not_connected" ? "FAILED" : retellEndStatus(reason, answered))
      : null;
    const duration = typeof call.duration_ms === "number" && call.duration_ms >= 0 ? Math.round(call.duration_ms / 1000) : null;
    const event_: ProviderCallEvent = {
      eventKey: `${callId}:${event}`, kind, providerCallId: callId, accountId: typeof call.agent_id === "string" ? call.agent_id : null,
      direction: call.direction === "inbound" ? "INBOUND" : call.direction === "outbound" ? "OUTBOUND" : null, leg: "CUSTOMER",
      from: normalizeCallNumber(typeof call.from_number === "string" ? call.from_number : null), to: normalizeCallNumber(typeof call.to_number === "string" ? call.to_number : null),
      status, occurredAt: event === "call_started" ? started : ended ?? started, durationSeconds: event === "call_ended" ? duration : null, detail: reason ?? null,
      analysis: event === "call_analyzed" ? retellAnalysis(call) : null,
    };
    return [event_];
  },

  webhookResponse() {
    return {body: "", contentType: "text/plain"};
  },

  async verifyCredentials(account, apiKey) {
    const agentId = account.externalAccountId ?? "";
    if (!AGENT_ID.test(agentId)) return {ok: false, note: "Enter the Retell agent ID used for the voice assistant."};
    const agent = await new Retell({apiKey}).agent.retrieve(agentId);
    return agent.agent_id === agentId ? {ok: true, note: "Retell confirmed the agent exists for this API key."} : {ok: false, note: "Retell did not return this agent."};
  },

  async initiateCall() { throw new ProviderNotSupportedError("starting calls"); },
  async endCall() { throw new ProviderNotSupportedError("ending calls"); },

  async readAiCallAnalysis(account, apiKey, providerCallId) {
    if (!/^[A-Za-z0-9_-]{6,80}$/.test(providerCallId)) return null;
    let call: Record<string, unknown>;
    try { call = await new Retell({apiKey}).call.retrieve(providerCallId) as unknown as Record<string, unknown>; } catch { return null; }
    // Only calls of the company's own agent: another agent's calls on the same Retell account are never read.
    if (!call || call.agent_id !== account.externalAccountId) return null;
    return {callType: typeof call.call_type === "string" ? call.call_type : "unknown", analysis: retellAnalysis(call)};
  },

  async placeAiCall(account, apiKey, request: AiCallRequest) {
    const agentId = account.externalAccountId ?? "";
    if (!AGENT_ID.test(agentId)) throw new ProviderNotSupportedError("AI calls without a Retell agent ID");
    const call = await new Retell({apiKey}).call.createPhoneCall({
      from_number: request.from, to_number: request.to, override_agent_id: agentId,
      metadata: request.metadata, retell_llm_dynamic_variables: request.dynamicVariables,
    });
    if (typeof call.call_id !== "string" || !/^[A-Za-z0-9_-]{6,80}$/.test(call.call_id)) throw new WebhookPayloadError("Retell did not return a call ID.");
    return {providerCallId: call.call_id};
  },

  async connectSipLine(account, apiKey, request: SipLineRequest) {
    const agentId = account.externalAccountId ?? "";
    if (!AGENT_ID.test(agentId)) throw new ProviderNotSupportedError("connecting a line without a Retell agent ID");
    const body = retellSipLineRequest({...request, registered: true}, agentId, request.nickname);
    const client = new Retell({apiKey});
    try {
      await client.phoneNumber.import(body);
      return {created: true};
    } catch (error) {
      const status = retellStatus(error);
      // Already connected to this account: update the line's server, login and agent instead.
      if (status !== 409 && !/already exist/i.test(error instanceof Error ? error.message : "")) throw asRequestError(error);
      try {
        await client.phoneNumber.update(request.phoneNumber, {
          termination_uri: body.termination_uri, auth_username: body.sip_trunk_auth_username, auth_password: body.sip_trunk_auth_password,
          transport: body.transport, nickname: body.nickname, outbound_agents: body.outbound_agents, allowed_outbound_country_list: body.allowed_outbound_country_list,
        });
        return {created: false};
      } catch (updateError) {
        // Not on this account (for example another Retell workspace holds it): report the first refusal.
        if (retellStatus(updateError) === 404) throw asRequestError(error);
        throw asRequestError(updateError);
      }
    }
  },

  async removeNumber(apiKey, phoneNumber) {
    try { await new Retell({apiKey}).phoneNumber.delete(phoneNumber); }
    catch (error) { throw asRequestError(error); }
  },
};

function retellStatus(error: unknown): number | undefined {
  const status = (error as {status?: unknown} | null)?.status;
  return typeof status === "number" ? status : undefined;
}

/** Retell's error without its request details (which would include the SIP password). */
function asRequestError(error: unknown): ProviderRequestError {
  const raw = error instanceof Error ? error.message : "";
  const message = (/"message"\s*:\s*"([^"]{1,300})"/.exec(raw)?.[1] ?? raw.replace(/^\d{3}\s*/, "")).slice(0, 300);
  return new ProviderRequestError(retellStatus(error), message);
}
