import type { CallDirection, CallStatus } from "../model";

/*
 * The telephony adapter contract (docs/TELEPHONY_PROVIDERS.md#adapter). Every
 * adapter verifies webhook signatures with the provider's own method and turns
 * provider payloads into normalized events; EstateOS decides what they change.
 * Credentials are passed in by the server for each call and never stored here.
 */

export const PROVIDER_TYPES = ["TWILIO", "RETELL", "PBX", "OTHER_APPROVED_PROVIDER"] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export interface ProviderCapabilities {
  /** EstateOS can start an agent's call through the provider (click-to-call). */
  outboundCalls: boolean;
  endCall: boolean;
  statusEvents: boolean;
  inboundEvents: boolean;
  recordingEvents: boolean;
  transcripts: boolean;
  /** An AI voice agent platform (used only by the voice assistant, never for agents' calls). */
  voiceAgent: boolean;
  /** Signed webhooks EstateOS can verify. */
  verifiedWebhooks: boolean;
}

export interface WebhookRequest {
  /** The exact body bytes as received (signatures cover them). */
  rawBody: string;
  contentType: string;
  /** The value of the adapter's signature header, or null when absent. */
  signature: string | null;
  /** The public URL the provider called (from APP_ORIGIN, never the Host header). */
  url: string;
}

export type ProviderEventKind = "CALL_STATUS" | "RECORDING" | "TRANSCRIPT" | "ANALYSIS";

export interface ProviderCallEvent {
  /** Unique per delivery meaning: a repeat of the same key is a duplicate. */
  eventKey: string;
  kind: ProviderEventKind;
  /** The call EstateOS tracks (for a bridged call, the leg EstateOS started). */
  providerCallId: string;
  /** The provider account the event came from, checked against the connection. */
  accountId: string | null;
  direction: CallDirection | null;
  /** AGENT: the leg ringing the agent's phone; CUSTOMER: the customer's leg (or an incoming call). */
  leg: "AGENT" | "CUSTOMER";
  from: string | null;
  to: string | null;
  status: CallStatus | null;
  occurredAt: string | null;
  durationSeconds: number | null;
  /** Provider wording kept for diagnostics (for example a disconnection reason). */
  detail: string | null;
  /** ANALYSIS events: the provider's post-call analysis, read only for AI agent calls (src/modules/ai-calls/analysis.ts). */
  analysis?: Record<string, unknown> | null;
}

export class WebhookPayloadError extends Error {
  constructor(message: string) { super(message); this.name = "WebhookPayloadError"; }
}

export interface OutboundCallRequest {
  /** The company line (caller ID). */
  from: string;
  /** The agent's own phone, rung first. */
  agentNumber: string;
  /** The customer's number on record. */
  customerNumber: string;
  /** Where the provider sends signed status events. */
  statusCallbackUrl: string;
}

/** An AI agent call (docs/AI_CALLING_AGENT_PLAN.md): the provider's voice agent rings the lead directly. */
export interface AiCallRequest {
  /** The company line (caller ID), as registered with the provider. */
  from: string;
  /** The lead's number on record. */
  to: string;
  /** Echoed back on every webhook; never trusted for the company (that comes from the connection). */
  metadata: {organizationId: string; jobId: string; callRecordId: string};
  /** Values the agent's prompt uses ({{first_name}} and so on). Strings only. */
  dynamicVariables: Record<string, string>;
}

export interface TelephonyAdapter {
  type: ProviderType;
  label: string;
  capabilities: ProviderCapabilities;
  /** The request header carrying the signature, lower case. */
  signatureHeader: string | null;
  /** What to store as externalAccountId, for the settings form. */
  accountIdLabel: string;
  accountIdPattern: RegExp | null;
  verifyWebhook(request: WebhookRequest, secret: string): Promise<boolean>;
  /** Throws WebhookPayloadError for a payload that is not a well-formed provider event. */
  parseWebhook(request: WebhookRequest): ProviderCallEvent[];
  /** What the provider expects back from a webhook. */
  webhookResponse(): {body: string; contentType: string};
  /** Checks the credentials with the provider (an external request). */
  verifyCredentials(account: {externalAccountId: string | null}, secret: string): Promise<{ok: boolean; note: string}>;
  initiateCall(account: {externalAccountId: string | null}, secret: string, request: OutboundCallRequest): Promise<{providerCallId: string}>;
  endCall(account: {externalAccountId: string | null}, secret: string, providerCallId: string): Promise<void>;
  /** Only voice agent platforms: read one finished call of the account's own agent (its post-call analysis only). */
  readAiCallAnalysis?(account: {externalAccountId: string | null}, secret: string, providerCallId: string): Promise<{callType: string; analysis: Record<string, unknown>} | null>;
  /** Only voice agent platforms: start an AI agent call to a lead. */
  placeAiCall?(account: {externalAccountId: string | null}, secret: string, request: AiCallRequest): Promise<{providerCallId: string}>;
  /**
   * Only voice agent platforms: connect a company's own SIP line (number, server, login) to the account's agent,
   * or update it when it is already connected. The password is passed through and never returned.
   */
  connectSipLine?(account: {externalAccountId: string | null}, secret: string, request: SipLineRequest): Promise<{created: boolean}>;
  /** Only voice agent platforms: remove a number connected with connectSipLine (used to undo a half-finished connect). */
  removeNumber?(secret: string, phoneNumber: string): Promise<void>;
}

export interface SipLineRequest {
  phoneNumber: string;
  sipServer: string;
  username: string;
  password: string;
  transport: "TCP" | "TLS" | "UDP";
  nickname: string;
}

/** A provider's refusal with its HTTP status, so callers can explain it without exposing internals. */
export class ProviderRequestError extends Error {
  constructor(readonly status: number | undefined, message: string) { super(message); this.name = "ProviderRequestError"; }
}

export class ProviderNotSupportedError extends Error {
  constructor(readonly operation: string) { super(`This provider does not support ${operation} in EstateOS.`); this.name = "ProviderNotSupportedError"; }
}
