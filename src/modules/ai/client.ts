"use client";

import { decodeEvents, type ChatStreamEvent } from "./protocol";
import type { RecordCard } from "./tools/cards";

interface ApiError { error?: {code?: string; message?: string} }

export class CopilotRequestError extends Error {
  constructor(message: string, public readonly code: string, public readonly status: number) { super(message); }
}

export interface ConversationSummary { id: string; title: string; messageCount: number; createdAt: string; updatedAt: string; lastMessageAt: string }
export interface StoredMessage { id: string; sequence: number; role: "USER" | "ASSISTANT"; content: string; via: "voice" | null; cards: RecordCard[]; createdAt: string }
export type CopilotStatus =
  | {enabled: false; code: string; message: string}
  | {enabled: true; role: string; organizationId: string; maxInputChars: number; voice?: {enabled: boolean};
    model: {available: true; model: string; displayName: string | null} | {available: false; model: string; code: string; message: string};
    usage: {period: string; user: {used: number; limit: number}; organization: {used: number; limit: number}}};

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  let body: ApiError & {data?: T} = {};
  try { body = await response.json(); } catch { /* non-JSON error page */ }
  if (!response.ok || body.data === undefined) {
    throw new CopilotRequestError(body.error?.message || fallback, body.error?.code || "REQUEST_FAILED", response.status);
  }
  return body.data;
}

const get = <T,>(path: string, fallback: string) => fetch(path, {credentials: "same-origin", cache: "no-store"}).then(response => readJson<T>(response, fallback));

export const getCopilotStatus = () => get<CopilotStatus>("/api/ai/status", "The AI Copilot status could not be loaded.");

export function listCopilotConversations(search = "") {
  const query = new URLSearchParams({limit: "50"});
  if (search.trim()) query.set("search", search.trim());
  return get<{conversations: ConversationSummary[]; total: number}>(`/api/ai/conversations?${query}`, "Conversations could not be loaded.");
}

export const getCopilotConversation = (id: string) =>
  get<{conversation: ConversationSummary; messages: StoredMessage[]}>(`/api/ai/conversations/${encodeURIComponent(id)}`, "This conversation could not be loaded.");

/** Short-lived provider tokens for voice mode (see src/modules/ai/server/voice.ts). */
export async function getVoiceToken<T>(kind: "deepgram" | "tts", organizationId: string, signal?: AbortSignal) {
  const response = await withCsrf(token => fetch(`/api/voice/${kind}-token`, {
    method: "POST", credentials: "same-origin", cache: "no-store", signal,
    headers: {"X-CSRF-Token": token, "X-EstateOS-Organization": organizationId},
  }));
  return readJson<T>(response, "Voice mode could not connect. Try again in a moment.");
}

/*
 * CSRF tokens. Every GET /api/auth/csrf issues a new token and replaces the
 * cookie, so two requests that each fetched their own token at the same time
 * (voice mode asks a question while fetching the next speech token) would
 * leave the first one with a token that no longer matches: "Your security
 * token has expired". The Copilot therefore shares one token, reused well
 * inside the cookie's 10-minute life, with concurrent callers sharing one
 * fetch. If something else on the page replaced the cookie, the rejected
 * request is sent once more with a fresh token (the server refused it before
 * doing anything, so this is safe).
 */
const CSRF_REUSE_MS = 5 * 60_000;
let csrfCache: {token: string; at: number} | null = null;
let csrfInFlight: Promise<string> | null = null;

async function csrfToken(fresh = false): Promise<string> {
  if (!fresh && csrfCache && Date.now() - csrfCache.at < CSRF_REUSE_MS) return csrfCache.token;
  if (fresh) csrfCache = null;
  csrfInFlight ??= (async () => {
    const response = await fetch("/api/auth/csrf", {credentials: "same-origin", cache: "no-store"});
    const body: ApiError & {csrfToken?: string} = await response.json().catch(() => ({}));
    if (!response.ok || !body.csrfToken) throw new CopilotRequestError(body.error?.message || "Could not prepare a secure request. Reload and try again.", "CSRF_UNAVAILABLE", response.status);
    csrfCache = {token: body.csrfToken, at: Date.now()};
    return body.csrfToken;
  })().finally(() => { csrfInFlight = null; });
  return csrfInFlight;
}

/** Sends a request with the shared CSRF token, retrying once with a fresh token if the server says it no longer matches. */
async function withCsrf(send: (token: string) => Promise<Response>) {
  const response = await send(await csrfToken());
  if (response.status !== 403) return response;
  const body: ApiError = await response.clone().json().catch(() => ({}));
  if (body.error?.code !== "INVALID_CSRF") return response;
  return send(await csrfToken(true));
}

export async function deleteCopilotConversation(id: string, organizationId: string) {
  const response = await withCsrf(token => fetch(`/api/ai/conversations/${encodeURIComponent(id)}`, {
    method: "DELETE", credentials: "same-origin", cache: "no-store",
    headers: {"X-CSRF-Token": token, "X-EstateOS-Organization": organizationId},
  }));
  return readJson<{id: string; deleted: true}>(response, "The conversation could not be deleted.");
}

/**
 * Send one question and read the NDJSON event stream. Errors before streaming
 * starts (session, validation, rate limit, allowance) are thrown; errors during
 * the stream arrive as `error` events.
 */
export async function streamCopilotChat(input: {message: string; conversationId: string | null; organizationId: string; signal: AbortSignal; onEvent: (event: ChatStreamEvent) => void; mode?: "voice"}) {
  const body = JSON.stringify({message: input.message, ...(input.conversationId ? {conversationId: input.conversationId} : {}), ...(input.mode ? {mode: input.mode} : {})});
  const response = await withCsrf(token => fetch("/api/ai/chat", {
    method: "POST", credentials: "same-origin", cache: "no-store", signal: input.signal,
    headers: {"Content-Type": "application/json", "X-CSRF-Token": token, "X-EstateOS-Organization": input.organizationId},
    body,
  }));
  if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("application/x-ndjson")) {
    await readJson(response, "The AI Copilot could not answer. Try again.");
    throw new CopilotRequestError("The AI Copilot returned an unexpected response.", "UNEXPECTED_RESPONSE", response.status);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    buffer += value;
    const {events, rest} = decodeEvents(buffer);
    buffer = rest;
    for (const event of events) {
      if (event.type === "done" || event.type === "error") finished = true;
      input.onEvent(event);
    }
  }
  const {events} = decodeEvents(`${buffer}\n`);
  for (const event of events) { if (event.type === "done" || event.type === "error") finished = true; input.onEvent(event); }
  if (!finished) throw new CopilotRequestError("The connection closed before the answer finished. Try again.", "STREAM_INTERRUPTED", 0);
}
