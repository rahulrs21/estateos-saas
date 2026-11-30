import "server-only";

import { normalizePhoneIdentity } from "../identity";
import type { MetaTemplate, templateComponents } from "../whatsapp-templates";
import { mediaUrlAllowed } from "../whatsapp-media";
import { readInboxSecret } from "./connections";

/*
 * The WhatsApp Cloud API (Meta Graph API), server only (docs/WHATSAPP_INTEGRATION_PLAN.md#phase-7b).
 * The access token is read from the server secret the connection names and is
 * never logged or returned. Phase 7B.1 sends only to the test recipients listed
 * in INBOX_WHATSAPP_TEST_RECIPIENTS; without that list nothing is sent at all.
 */

const DEFAULT_VERSION = "v27.0";
const TIMEOUT_MS = 15_000;

/** The Graph API origin. Tests may point it at a local fake server; nothing else is accepted. */
export function graphBase() {
  const override = process.env.INBOX_WHATSAPP_GRAPH_BASE?.trim();
  if (override && process.env.NODE_ENV !== "production" && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(override)) return override;
  return "https://graph.facebook.com";
}
export function graphVersion() {
  const value = process.env.INBOX_WHATSAPP_GRAPH_VERSION?.trim();
  return value && /^v\d{1,3}\.\d$/.test(value) ? value : DEFAULT_VERSION;
}

/**
 * Phase 7B.1 test mode: the numbers EstateOS may send to (E.164, comma separated).
 * Empty means live sending is off on this server.
 */
export function testRecipients(): string[] {
  return (process.env.INBOX_WHATSAPP_TEST_RECIPIENTS ?? "").split(",").map(item => normalizePhoneIdentity(item.trim())).filter((item): item is string => Boolean(item)).slice(0, 10);
}
export const liveSendingConfigured = () => testRecipients().length > 0;
/** Phase 7B.2: whether this server allows WhatsApp channels switched to real customers to send to them. Off unless set. */
export const realCustomersAllowed = () => process.env.INBOX_WHATSAPP_LIVE_SENDING?.trim() === "enabled";
/** Phase 7B.2: the cost guard, template messages per channel per day (Meta charges for them). */
export const dailyTemplateLimit = () => { const value = Number(process.env.INBOX_WHATSAPP_DAILY_TEMPLATE_LIMIT); return Number.isInteger(value) && value > 0 ? Math.min(value, 100_000) : 100; };
export const recipientAllowed = (identity: string) => testRecipients().includes(identity);

export const accessToken = (reference: string | null | undefined) => readInboxSecret(reference);

export interface GraphFailure {ok: false; status: number; code: string; message: string}
type GraphResult<T> = {ok: true; data: T} | GraphFailure;

/** Meta's error, reduced to a code and a short message safe to show administrators (no token, no payload). */
function failure(status: number, body: unknown): GraphFailure {
  const error = (body as {error?: {code?: unknown; error_subcode?: unknown; message?: unknown}} | null)?.error;
  const code = error?.code != null ? String(error.code).replace(/[^0-9A-Za-z_]/g, "").slice(0, 20) : String(status);
  const message = typeof error?.message === "string" ? error.message.replace(/\s+/g, " ").replace(/access token[^.]*/i, "access token problem").slice(0, 200) : `HTTP ${status}`;
  return {ok: false, status, code, message};
}

async function graph<T>(path: string, token: string, init: {method: "GET" | "POST"; body?: unknown} = {method: "GET"}): Promise<GraphResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${graphBase()}/${graphVersion()}/${path}`, {
      method: init.method, redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {Authorization: `Bearer ${token}`, ...(init.body ? {"Content-Type": "application/json"} : {})},
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {ok: false, status: 0, code: timeout ? "TIMEOUT" : "NETWORK", message: timeout ? "Meta did not answer in time." : "Meta could not be reached."};
  }
  const body = await response.json().catch(() => null);
  return response.ok ? {ok: true, data: body as T} : failure(response.status, body);
}

/** The connection check: Meta confirms the phone number ID with the token. */
export async function checkPhoneNumber(token: string, phoneNumberId: string) {
  if (!/^\d{5,30}$/.test(phoneNumberId)) return {ok: false, status: 0, code: "ACCOUNT", message: "The phone number ID must be digits."} satisfies GraphFailure;
  const result = await graph<{id?: string; display_phone_number?: string; verified_name?: string; quality_rating?: string}>(
    `${phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating`, token);
  if (!result.ok) return result;
  if (result.data.id !== phoneNumberId) return {ok: false, status: 200, code: "ACCOUNT", message: "Meta returned a different phone number."} satisfies GraphFailure;
  return {ok: true as const, displayNumber: (result.data.display_phone_number ?? "").slice(0, 32) || null, verifiedName: (result.data.verified_name ?? "").slice(0, 160) || null};
}

/**
 * Phase 7B.2: the WhatsApp Business Account really holds this phone number (its templates are listed from it).
 * A read-only request; nothing is sent to anyone.
 */
export async function checkBusinessAccount(token: string, businessAccountId: string, phoneNumberId: string) {
  if (!/^\d{5,30}$/.test(businessAccountId)) return {ok: false, status: 0, code: "BUSINESS_ACCOUNT", message: "The WhatsApp Business Account ID must be digits."} satisfies GraphFailure;
  const result = await graph<{data?: Array<{id?: string}>}>(`${businessAccountId}/phone_numbers?fields=id&limit=100`, token);
  if (!result.ok) return result;
  if (!(result.data.data ?? []).some(item => item.id === phoneNumberId)) {
    return {ok: false, status: 200, code: "BUSINESS_ACCOUNT", message: "This phone number does not belong to that WhatsApp Business Account."} satisfies GraphFailure;
  }
  return {ok: true as const};
}

/** Phase 7B.2: the account's message templates (every status; the caller offers only approved ones). Bounded to three pages. */
export async function listMessageTemplates(token: string, businessAccountId: string) {
  if (!/^\d{5,30}$/.test(businessAccountId)) return {ok: false, status: 0, code: "BUSINESS_ACCOUNT", message: "Add the WhatsApp Business Account ID to this channel in Inbox settings first."} satisfies GraphFailure;
  const templates: MetaTemplate[] = [];
  let after: string | null = null;
  for (let page = 0; page < 3; page++) {
    const query: URLSearchParams = new URLSearchParams({fields: "id,name,language,status,category,components,parameter_format", limit: "100", ...(after ? {after} : {})});
    const result: GraphResult<{data?: MetaTemplate[]; paging?: {cursors?: {after?: string}; next?: string}}> = await graph(`${businessAccountId}/message_templates?${query}`, token);
    if (!result.ok) return result;
    templates.push(...(result.data.data ?? []));
    after = result.data.paging?.next ? result.data.paging.cursors?.after ?? null : null;
    if (!after) break;
  }
  return {ok: true as const, templates};
}

export type WhatsAppMessage = {kind: "TEXT"; text: string} | {kind: "TEMPLATE"; name: string; language: string; components?: ReturnType<typeof templateComponents>}
  /** Phase 7G.2: a file uploaded to Meta first (its media ID), with an optional caption; documents keep their file name. */
  | {kind: "MEDIA"; type: "image" | "video" | "document"; mediaId: string; caption: string; fileName?: string};

/** Phase 7B.2: where a customer's media can be downloaded (Meta answers with a short-lived URL, its type, size and sha256). */
export async function whatsappMediaLookup(token: string, mediaId: string) {
  if (!/^[A-Za-z0-9_.-]{1,200}$/.test(mediaId)) return {ok: false, status: 0, code: "MEDIA_ID", message: "Not a WhatsApp media ID."} satisfies GraphFailure;
  const result = await graph<{url?: unknown; mime_type?: unknown; sha256?: unknown; file_size?: unknown; id?: unknown}>(encodeURIComponent(mediaId), token);
  if (!result.ok) return result;
  const url = typeof result.data.url === "string" ? result.data.url : "";
  return {ok: true as const, url, mimeType: typeof result.data.mime_type === "string" ? result.data.mime_type.slice(0, 100) : null,
    sha256: typeof result.data.sha256 === "string" && /^[0-9a-f]{64}$/i.test(result.data.sha256) ? result.data.sha256.toLowerCase() : null,
    sizeBytes: Number(result.data.file_size) > 0 ? Number(result.data.file_size) : null};
}

/**
 * Downloads the media with the token: only from Meta's media hosts (the token is sent along), no redirects,
 * at most maxBytes read. A larger file is refused without being read to the end.
 */
export async function downloadWhatsAppMedia(token: string, url: string, maxBytes: number) {
  const testOrigin = graphBase() === "https://graph.facebook.com" ? null : graphBase();
  if (!mediaUrlAllowed(url, testOrigin)) return {ok: false, status: 0, code: "URL_NOT_ALLOWED", message: "Not a WhatsApp media address."} satisfies GraphFailure;
  let response: Response;
  try {
    response = await fetch(url, {redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60_000), headers: {Authorization: `Bearer ${token}`}});
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {ok: false, status: 0, code: timeout ? "TIMEOUT" : "NETWORK", message: timeout ? "WhatsApp did not send the file in time." : "WhatsApp could not be reached."} satisfies GraphFailure;
  }
  if (!response.ok) return {ok: false, status: response.status, code: String(response.status), message: `HTTP ${response.status}`} satisfies GraphFailure;
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes) { await response.body?.cancel().catch(() => undefined); return {ok: false, status: 413, code: "TOO_LARGE", message: "The file is too large."} satisfies GraphFailure; }
  const reader = response.body?.getReader();
  if (!reader) return {ok: false, status: 0, code: "EMPTY", message: "WhatsApp sent no file."} satisfies GraphFailure;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel().catch(() => undefined); return {ok: false, status: 413, code: "TOO_LARGE", message: "The file is too large."} satisfies GraphFailure; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return {ok: true as const, bytes};
}

/**
 * Phase 7G.2: uploads a reply's file to Meta (POST /{phone-number-id}/media) with the channel's token; Meta answers with
 * a media ID used once in the message. The file and its media ID are never logged. A slow upload gets a minute.
 */
export async function uploadWhatsAppMedia(token: string, phoneNumberId: string, file: {bytes: Uint8Array; mimeType: string; fileName: string}) {
  if (!/^\d{5,30}$/.test(phoneNumberId)) return {ok: false, status: 0, code: "ACCOUNT", message: "The phone number ID must be digits."} satisfies GraphFailure;
  const form = new FormData();
  form.set("messaging_product", "whatsapp");
  form.set("type", file.mimeType);
  const copy = new Uint8Array(file.bytes.byteLength);
  copy.set(file.bytes);
  form.set("file", new Blob([copy], {type: file.mimeType}), file.fileName);
  let response: Response;
  try {
    response = await fetch(`${graphBase()}/${graphVersion()}/${phoneNumberId}/media`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(60_000), headers: {Authorization: `Bearer ${token}`}, body: form,
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {ok: false, status: 0, code: timeout ? "TIMEOUT" : "NETWORK", message: timeout ? "Meta did not take the file in time." : "Meta could not be reached."} satisfies GraphFailure;
  }
  const body = await response.json().catch(() => null) as {id?: unknown} | null;
  if (!response.ok) return failure(response.status, body);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[A-Za-z0-9_.-]{1,200}$/.test(id)) return {ok: false, status: response.status, code: "NO_MEDIA_ID", message: "Meta accepted the file but returned no media ID."} satisfies GraphFailure;
  return {ok: true as const, mediaId: id};
}

/** Sends one message. Only an accepted response with a message ID counts as sent. */
export async function sendWhatsAppMessage(token: string, phoneNumberId: string, to: string, message: WhatsAppMessage) {
  const recipient = to.replace(/\D/g, "");
  const body = message.kind === "TEXT"
    ? {messaging_product: "whatsapp", recipient_type: "individual", to: recipient, type: "text", text: {preview_url: false, body: message.text}}
    : message.kind === "MEDIA"
    ? {messaging_product: "whatsapp", recipient_type: "individual", to: recipient, type: message.type,
      [message.type]: {id: message.mediaId, ...(message.caption ? {caption: message.caption} : {}), ...(message.type === "document" && message.fileName ? {filename: message.fileName} : {})}}
    : {messaging_product: "whatsapp", recipient_type: "individual", to: recipient, type: "template",
      template: {name: message.name, language: {code: message.language}, ...(message.components?.length ? {components: message.components} : {})}};
  const result = await graph<{messages?: Array<{id?: unknown}>}>(`${phoneNumberId}/messages`, token, {method: "POST", body});
  if (!result.ok) return result;
  const id = result.data.messages?.[0]?.id;
  if (typeof id !== "string" || !id.trim()) return {ok: false, status: 200, code: "NO_MESSAGE_ID", message: "Meta accepted the request but returned no message ID."} satisfies GraphFailure;
  return {ok: true as const, providerMessageId: id.slice(0, 200)};
}

// --- Embedded Signup (one-click "Connect WhatsApp", docs/CHANNEL_ADAPTERS.md#embedded-signup) ----------------------

/**
 * Swaps the one-time code from Meta's signup popup (valid for about 30 seconds) for the customer's business token, on
 * the server with EstateOS's app secret. The token is returned to the caller only, never logged.
 */
export async function exchangeSignupCode(appId: string, appSecret: string, code: string): Promise<{ok: true; token: string} | GraphFailure> {
  const query = new URLSearchParams({client_id: appId, client_secret: appSecret, code});
  let response: Response;
  try {
    response = await fetch(`${graphBase()}/${graphVersion()}/oauth/access_token?${query}`, {redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS)});
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {ok: false, status: 0, code: timeout ? "TIMEOUT" : "NETWORK", message: timeout ? "Meta did not answer in time." : "Meta could not be reached."};
  }
  const body = await response.json().catch(() => null) as {access_token?: unknown} | null;
  if (!response.ok) return failure(response.status, body);
  const token = typeof body?.access_token === "string" ? body.access_token : "";
  return /^[A-Za-z0-9._|-]{40,2048}$/.test(token) ? {ok: true, token} : {ok: false, status: response.status, code: "TOKEN", message: "Meta did not return a usable token."};
}

/**
 * Subscribes EstateOS to the customer's WhatsApp Business Account, with the account's webhooks sent to this channel's
 * own address (an account-level override), so every company's messages reach its own channel.
 */
export async function subscribeAccountWebhooks(token: string, businessAccountId: string, callbackUrl: string, verifyToken: string) {
  if (!/^\d{5,30}$/.test(businessAccountId)) return {ok: false, status: 0, code: "BUSINESS_ACCOUNT", message: "The WhatsApp Business Account ID must be digits."} satisfies GraphFailure;
  return graph<{success?: boolean}>(`${businessAccountId}/subscribed_apps`, token, {method: "POST", body: {override_callback_uri: callbackUrl, verify_token: verifyToken}});
}

/** Registers the customer's number on the Cloud API; the PIN becomes its two-step verification PIN. */
export async function registerPhoneNumber(token: string, phoneNumberId: string, pin: string) {
  if (!/^\d{5,30}$/.test(phoneNumberId) || !/^\d{6}$/.test(pin)) return {ok: false, status: 0, code: "INPUT", message: "A phone number ID and a 6-digit PIN are needed."} satisfies GraphFailure;
  return graph<{success?: boolean}>(`${phoneNumberId}/register`, token, {method: "POST", body: {messaging_product: "whatsapp", pin}});
}
