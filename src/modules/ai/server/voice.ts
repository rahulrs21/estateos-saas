import "server-only";

import { cookies } from "next/headers";
import { getSession } from "@/lib/auth/session";
import { assertExpectedOrganization } from "@/lib/http/request-policy";
import { enforceRateLimit } from "@/lib/rate-limit/server";
import { authCookies, getAppOrigin } from "@/modules/auth/server/config";
import { authJson } from "@/modules/auth/server/http";
import { validateMutationRequest } from "@/modules/auth/server/request-policy";
import { leadErrorResponse } from "@/modules/leads/server/http";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { listInventory } from "@/modules/inventory/server/service";
import {
  DEEPGRAM_GRANT_URL, DEEPGRAM_TOKEN_TTL_SECONDS, ELEVENLABS_MODEL_ID, ELEVENLABS_TOKEN_URL, readVoiceConfig, type VoiceConfig,
} from "../voice/config";
import { buildKeyterms } from "../voice/keyterms";
import { requireAiConfig } from "./anthropic";
import { usageSummary } from "./store";

/*
 * Copilot voice mode tokens. The browser talks to Deepgram (speech to text)
 * and ElevenLabs (text to speech) directly, but only with short-lived tokens
 * issued here after the same checks as the chat route: origin and CSRF, a
 * verified session, ACTIVE membership in the server-resolved company, and a
 * rate limit. The questions themselves still go through POST /api/ai/chat,
 * which applies role permissions and the monthly allowance to every turn.
 */

const PROVIDER_TIMEOUT_MS = 8_000;

export function voiceConfiguration() {
  return readVoiceConfig(process.env);
}

function requireVoiceConfig(): VoiceConfig {
  const result = voiceConfiguration();
  if (result.ok) return result.config;
  console.warn(JSON.stringify({event: "ai.voice.config", missing: result.missing}));
  throw new WorkspaceError("VOICE_NOT_CONFIGURED", 503, "Voice mode is not set up on this server yet.");
}

async function authorizeVoiceRequest(request: Request, scope: string, limit: number) {
  validateMutationRequest(request, {origin: getAppOrigin(), csrfToken: (await cookies()).get(authCookies().csrf.name)?.value});
  if (!await getSession()) throw new WorkspaceError("UNAUTHENTICATED", 401, "Sign in to continue.");
  // Membership and company first, so nothing about this server's setup is revealed to other companies.
  const context = await requireActiveOrganizationRequest();
  assertExpectedOrganization(request.headers.get("x-estateos-organization"), context.organizationId);
  const config = requireAiConfig();
  const voice = requireVoiceConfig();
  await enforceRateLimit([
    {rule: {scope: `${scope}.member`, limit, windowSeconds: 60}, subject: context.membership.id},
    {rule: {scope: `${scope}.company`, limit: limit * 20, windowSeconds: 60}, subject: context.organizationId},
  ], "Voice mode is being started too often. Wait a moment and try again.");
  return {config, voice, context};
}

async function providerJson(url: string, init: RequestInit, provider: string): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {...init, cache: "no-store", signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)});
  } catch {
    console.warn(JSON.stringify({event: "ai.voice.token_failed", provider, status: null}));
    throw new WorkspaceError("VOICE_PROVIDER_UNAVAILABLE", 503, "Voice mode could not connect. Try again in a moment.");
  }
  // The body of a failed call is never logged or returned: only the status.
  if (!response.ok) {
    // 401/403 mean the provider refused our key (wrong key, or one without the rights to issue tokens):
    // a server set-up problem, so say so in the log. The member still gets the general message.
    const hint = response.status === 401 || response.status === 403
      ? provider === "deepgram"
        ? "Deepgram refused DEEPGRAM_API_KEY: check the key, and that its role can create temporary tokens (Member or higher)."
        : "ElevenLabs refused ELEVENLABS_API_KEY: check the key and its permissions."
      : undefined;
    console.warn(JSON.stringify({event: "ai.voice.token_failed", provider, status: response.status, ...(hint ? {hint} : {})}));
    throw new WorkspaceError("VOICE_PROVIDER_UNAVAILABLE", 503, "Voice mode could not connect. Try again in a moment.");
  }
  return await response.json().catch(() => ({})) as Record<string, unknown>;
}

/**
 * Project, developer and community names this member can already see in the
 * CRM (same inventory service and role rules as the Inventory pages), so
 * Deepgram recognises them. Members without inventory access, or any error,
 * simply get the common UAE terms. People's names are never used.
 */
async function companyKeyterms() {
  const names: Array<string | null | undefined> = [];
  const [projects, developers] = await Promise.allSettled([
    listInventory("projects", {limit: 40, offset: 0}) as Promise<{projects?: Array<{projectName?: string | null; community?: string | null; area?: string | null; developer?: {name?: string | null} | null}>}>,
    listInventory("developers", {limit: 30, offset: 0}) as Promise<{developers?: Array<{name?: string | null}>}>,
  ]);
  if (projects.status === "fulfilled") for (const project of projects.value.projects ?? []) names.push(project.projectName, project.developer?.name, project.community, project.area);
  if (developers.status === "fulfilled") for (const developer of developers.value.developers ?? []) names.push(developer.name);
  return buildKeyterms(names);
}

/**
 * POST /api/voice/deepgram-token: a 30-second Deepgram token, used once to open
 * the speech-to-text socket. Starting voice mode is refused when the member's
 * or company's monthly allowance is already used, so no audio is streamed for
 * questions that could not be answered. Also returns the keyterms for this
 * member (see companyKeyterms).
 */
export async function deepgramTokenResponse(request: Request) {
  try {
    const {config, voice, context} = await authorizeVoiceRequest(request, "ai.voice.stt", 6);
    const usage = await usageSummary(context, config);
    if (usage.user.used >= usage.user.limit || usage.organization.used >= usage.organization.limit) {
      throw new WorkspaceError("AI_QUOTA_EXCEEDED", 429, "You have used this month's AI allowance, so voice mode is not available until next month.");
    }
    const keyterms = companyKeyterms();
    const body = await providerJson(DEEPGRAM_GRANT_URL, {
      method: "POST", headers: {Authorization: `Token ${voice.deepgramApiKey}`, "Content-Type": "application/json"},
      body: JSON.stringify({ttl_seconds: DEEPGRAM_TOKEN_TTL_SECONDS}),
    }, "deepgram");
    const token = typeof body.access_token === "string" ? body.access_token : null;
    if (!token) throw new WorkspaceError("VOICE_PROVIDER_UNAVAILABLE", 503, "Voice mode could not connect. Try again in a moment.");
    return authJson({data: {token, expiresIn: typeof body.expires_in === "number" ? body.expires_in : DEEPGRAM_TOKEN_TTL_SECONDS, keyterms: await keyterms}});
  } catch (error) { return leadErrorResponse(error); }
}

/**
 * POST /api/voice/tts-token: a single-use ElevenLabs token for one spoken
 * answer (consumed when the socket opens), plus the voice and model to use.
 */
export async function ttsTokenResponse(request: Request) {
  try {
    const {voice} = await authorizeVoiceRequest(request, "ai.voice.tts", 30);
    const body = await providerJson(ELEVENLABS_TOKEN_URL, {method: "POST", headers: {"xi-api-key": voice.elevenLabsApiKey}}, "elevenlabs");
    const token = typeof body.token === "string" ? body.token : null;
    if (!token) throw new WorkspaceError("VOICE_PROVIDER_UNAVAILABLE", 503, "Voice mode could not connect. Try again in a moment.");
    return authJson({data: {token, voiceId: voice.voiceId, modelId: ELEVENLABS_MODEL_ID}});
  } catch (error) { return leadErrorResponse(error); }
}
