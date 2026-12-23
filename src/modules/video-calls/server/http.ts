import "server-only";

import { connection } from "next/server";
import { parseWorkspaceJsonRequest } from "@/lib/http/request-policy";
import { enforceRateLimit, requestClientIp } from "@/lib/rate-limit/server";
import { getAppOrigin } from "@/modules/auth/server/config";
import { authJson } from "@/modules/auth/server/http";
import { validateCsrfRequest } from "@/modules/auth/server/request-policy";
import { errorResponse, read, write } from "@/modules/communications/server/http";
import { guestState, handleWebhook, knock, publicCall } from "./public";
import {
  cancelCall, createCall, decideGuest, declineCall, endCall, getCall, inviteColleagues, joinCall, listCalls, moderate, ringingCalls, saveNotes, setGuestLink, subjectCalls, updateCall,
} from "./service";

/*
 * Video call endpoints (docs/VIDEO_CALLS.md#api). Members: a verified session,
 * and for changes same-origin, the CSRF token and the company header. Guests:
 * the signed link, same-origin and rate limits. LiveKit: its signed webhooks.
 */

export const listResponse = (request: Request) => read(request, "video.list", listCalls);
export const createResponse = (request: Request) => write(request, "video.create", createCall, 201);
export const subjectResponse = (request: Request) => read(request, "video.subject", subjectCalls);
export const ringingResponse = (request: Request) => read(request, "video.ringing", context => ringingCalls(context));
export const getResponse = (request: Request, id: string) => read(request, "video.get", context => getCall(context, id));
export const updateResponse = (request: Request, id: string) => write(request, "video.update", (context, body) => updateCall(context, id, body));

const ACTIONS = {
  join: (context, id) => joinCall(context, id), end: (context, id) => endCall(context, id), cancel: (context, id) => cancelCall(context, id), decline: (context, id) => declineCall(context, id),
  invite: inviteColleagues, notes: saveNotes, link: setGuestLink, moderate,
} satisfies Record<string, (context: Parameters<typeof getCall>[0], id: string, body: unknown) => Promise<unknown>>;

export function actionResponse(request: Request, id: string, action: string) {
  if (!Object.hasOwn(ACTIONS, action)) return authJson({error: {code: "NOT_FOUND", message: "Not found."}}, 404);
  return write(request, `video.${action}`, (context, body) => ACTIONS[action as keyof typeof ACTIONS](context, id, body));
}
export const guestDecisionResponse = (request: Request, id: string, guestId: string) => write(request, "video.guest", (context, body) => decideGuest(context, id, guestId, body));

async function guest(request: Request, endpoint: string, work: () => Promise<unknown>, status = 200) {
  await connection();
  try { validateCsrfRequest(request, getAppOrigin()); return authJson({data: await work()}, status); } catch (error) { return errorResponse(endpoint, error); }
}
export const publicCallResponse = (request: Request, key: string) => guest(request, "video.public.get", async () => {
  await enforceRateLimit([{rule: {scope: "video.public.ip", limit: 120, windowSeconds: 60}, subject: requestClientIp(request) ?? ""}], "Too many requests. Wait a moment and try again.");
  return {call: await publicCall(key)};
});
export const knockResponse = (request: Request, key: string) => guest(request, "video.public.knock", async () => knock(request, key, await parseWorkspaceJsonRequest(request, 2048)), 201);
export const guestStateResponse = (request: Request, key: string, guestId: string) => guest(request, "video.public.state", async () => {
  await enforceRateLimit([{rule: {scope: "video.state.guest", limit: 60, windowSeconds: 60}, subject: guestId.slice(0, 40)}], "Too many requests. Wait a moment.");
  return guestState(key, guestId, request.headers.get("x-guest-token"));
});

const MAX_WEBHOOK_BYTES = 64 * 1024;
export async function webhookResponse(request: Request) {
  await connection();
  try {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_WEBHOOK_BYTES) return new Response(null, {status: 413});
    const body = await request.text();
    if (body.length > MAX_WEBHOOK_BYTES) return new Response(null, {status: 413});
    return new Response(null, {status: await handleWebhook(body, request.headers.get("authorization")) ? 204 : 401});
  } catch (error) { return errorResponse("video.webhook", error); }
}
