import "server-only";

import { createHash } from "node:crypto";
import { GUPSHUP_APP_ID, gupshupMediaUrlAllowed, type GupshupTemplate } from "../gupshup";

/*
 * Gupshup's API for ordinary (self-serve) accounts, server only (docs/CHANNEL_ADAPTERS.md#gupshup). The API key is
 * the company's own, decrypted for the call and sent in a header; it is never logged or returned. Who may be
 * messaged is decided before this file is reached: the same approval, opt-out and test-number rules as Meta's.
 */

const LIVE = "https://api.gupshup.io";
const TIMEOUT_MS = 15_000;

/** Gupshup's API origin. Tests may point it at a local fake server; nothing else is accepted. */
export function gupshupBase() {
  const override = process.env.INBOX_GUPSHUP_API_BASE?.trim();
  if (override && process.env.NODE_ENV !== "production" && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(override)) return override;
  return LIVE;
}
export const gupshupTestOrigin = () => gupshupBase() === LIVE ? null : gupshupBase();

export interface GupshupFailure {ok: false; status: number; code: string; message: string}
type Result = {ok: true; data: Record<string, unknown>} | GupshupFailure;

async function call(path: string, apiKey: string, form?: Record<string, string>): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(`${gupshupBase()}${path}`, {
      method: form ? "POST" : "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {apikey: apiKey, Accept: "application/json"}, body: form ? new URLSearchParams(form) : undefined,
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {ok: false, status: 0, code: timeout ? "TIMEOUT" : "NETWORK", message: timeout ? "Gupshup did not answer in time." : "Gupshup could not be reached."};
  }
  const body: unknown = await response.json().catch(() => null);
  const data = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
  // A refusal can also come with a success status and "status": "error" in the body.
  if (response.ok && data.status !== "error") return {ok: true, data};
  const raw = typeof data.message === "string" ? data.message : typeof (data.message as {message?: unknown} | undefined)?.message === "string" ? (data.message as {message: string}).message : `HTTP ${response.status}`;
  return {ok: false, status: response.status, code: String(response.status), message: raw.split(apiKey).join("[key]").replace(/\s+/g, " ").slice(0, 200)};
}

const invalidApp = {ok: false, status: 0, code: "APP_ID", message: "The Gupshup App ID is not valid."} satisfies GupshupFailure;
const templatesPath = (appId: string, page: number, size: number) => `/wa/app/${appId}/template?pageNo=${page}&pageSize=${size}`;

/** The connection check: Gupshup opens this app with this key (one template is asked for; nothing is sent to anyone). */
export async function checkGupshupApp(apiKey: string, appId: string): Promise<{ok: true} | GupshupFailure> {
  if (!GUPSHUP_APP_ID.test(appId)) return invalidApp;
  const result = await call(templatesPath(appId, 0, 1), apiKey);
  if (!result.ok) return result;
  return Array.isArray(result.data.templates) ? {ok: true} : {ok: false, status: 200, code: "ANSWER", message: "Gupshup gave an answer EstateOS cannot read."};
}

/** The app's templates (every status; the caller offers only approved ones). Bounded to three pages. */
export async function listGupshupTemplates(apiKey: string, appId: string): Promise<{ok: true; templates: GupshupTemplate[]} | GupshupFailure> {
  if (!GUPSHUP_APP_ID.test(appId)) return invalidApp;
  const templates: GupshupTemplate[] = [];
  for (let page = 0; page < 3; page++) {
    const result = await call(templatesPath(appId, page, 100), apiKey);
    if (!result.ok) return result;
    const rows = Array.isArray(result.data.templates) ? result.data.templates as GupshupTemplate[] : [];
    templates.push(...rows);
    if (rows.length < 100) break;
  }
  return {ok: true, templates};
}

export type GupshupMessage = {kind: "TEXT"; text: string} | {kind: "TEMPLATE"; templateId: string; params: string[]};

/** Sends one message. Only an accepted response with a message ID counts as sent; receipts come back with the same ID. */
export async function sendGupshupMessage(apiKey: string, sender: {appName: string; number: string}, to: string, message: GupshupMessage): Promise<{ok: true; providerMessageId: string} | GupshupFailure> {
  const common = {channel: "whatsapp", source: sender.number.replace(/\D/g, ""), destination: to.replace(/\D/g, ""), "src.name": sender.appName};
  const result = message.kind === "TEXT"
    ? await call("/wa/api/v1/msg", apiKey, {...common, message: JSON.stringify({type: "text", text: message.text, previewUrl: false})})
    : await call("/wa/api/v1/template/msg", apiKey, {...common, template: JSON.stringify({id: message.templateId, params: message.params})});
  if (!result.ok) return result;
  const id = result.data.messageId;
  if (typeof id !== "string" || !id.trim()) return {ok: false, status: 200, code: "NO_MESSAGE_ID", message: "Gupshup accepted the request but returned no message ID."};
  return {ok: true, providerMessageId: id.slice(0, 200)};
}

/** Sent, delivered, read, other delivery events and incoming messages, added up as Gupshup documents (1 + 2 + 4 + 16 + 64). */
const WEBHOOK_MODES = "87";

/** Asks Gupshup to send the app's messages and receipts to this address, in its own format (version 2). */
export async function addGupshupWebhook(apiKey: string, appId: string, url: string): Promise<{ok: true} | GupshupFailure> {
  if (!GUPSHUP_APP_ID.test(appId)) return invalidApp;
  const result = await call(`/wa/app/${appId}/subscription`, apiKey, {url, tag: `estateos-${createHash("sha256").update(url).digest("hex").slice(0, 8)}`, version: "2", modes: WEBHOOK_MODES, doCheck: "true"});
  // doCheck makes Gupshup refuse an address it already has: checking a channel again is not a failure.
  if (result.ok || /already|duplicate/i.test(result.message)) return {ok: true};
  return {...result, message: result.message.split(url).join("[address]")};
}

/** Downloads a customer's file from Gupshup's file host (the address is its own proof; the API key is never sent there). */
export async function downloadGupshupMedia(url: string, maxBytes: number): Promise<{ok: true; bytes: Uint8Array} | GupshupFailure> {
  if (!gupshupMediaUrlAllowed(url, gupshupTestOrigin())) return {ok: false, status: 0, code: "URL_NOT_ALLOWED", message: "Not a Gupshup media address."};
  let response: Response;
  const tooLarge = {ok: false, status: 413, code: "TOO_LARGE", message: "The file is too large."} satisfies GupshupFailure;
  try {
    response = await fetch(url, {redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60_000)});
    if (!response.ok) return {ok: false, status: response.status, code: String(response.status), message: `HTTP ${response.status}`};
    if (Number(response.headers.get("content-length")) > maxBytes) { await response.body?.cancel().catch(() => undefined); return tooLarge; }
    const reader = response.body?.getReader();
    if (!reader) return {ok: false, status: 0, code: "EMPTY", message: "Gupshup sent no file."};
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel().catch(() => undefined); return tooLarge; }
      chunks.push(value);
    }
    return {ok: true, bytes: new Uint8Array(Buffer.concat(chunks))};
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {ok: false, status: 0, code: timeout ? "TIMEOUT" : "NETWORK", message: timeout ? "Gupshup did not send the file in time." : "Gupshup could not be reached."};
  }
}
