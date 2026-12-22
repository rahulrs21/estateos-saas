import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { enforceRateLimit, requestClientIp } from "@/lib/rate-limit/server";
import { asServer, sdk } from "@/modules/communications/server/data";
import { idSchema, parseInput } from "@/modules/communications/server/validation";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { callIdFromRoom, guestIdentity, guestNameSchema, MAX_GUESTS_PER_CALL, parseIdentity } from "../model";
import { videoConfig } from "./config";
import { guestLinkValid, guestToken, guestTokenValid, readGuestLinkKey } from "./guest-link";
import { closeRoom, connectionFor, nudgeRoom, removeFromRoom, verifiedWebhook } from "./livekit";
import { finishEmptyCall } from "./service";

/*
 * Guests: people with a client link and no account (docs/VIDEO_CALLS.md#client-links).
 * Every request proves the link's signature against the call's current link
 * version. A wrong, replaced or switched-off link and a missing call look the same.
 */

const notFound = () => new WorkspaceError("NOT_FOUND", 404, "This call link is not valid any more. Ask for a new one.");

async function callForKey(key: string) {
  const parsed = readGuestLinkKey(key), {config} = videoConfig();
  if (!parsed || !config) return null;
  const {calls: [call]} = await asServer("VideoCallForServer", dc => sdk.videoCallForServer(dc, {id: parsed.callId}));
  if (!call || !call.guestAccess || !guestLinkValid(config.apiSecret, parsed.callId, call.guestLinkVersion, parsed.signature)) return null;
  return {call, callId: parsed.callId, secret: config.apiSecret};
}

/** What a guest sees before joining: the company, the title and the host's name. Nothing about leads or colleagues. */
export async function publicCall(key: string) {
  const found = await callForKey(key);
  if (!found) return null;
  const {call} = found;
  return {title: call.title, company: call.organization.name, host: call.hostMembership.userProfile?.displayName || "Your agent", status: call.status, scheduled: call.scheduled, startsAt: call.startsAt, durationMinutes: call.durationMinutes, waitingRoom: call.waitingRoom};
}
export type PublicVideoCall = NonNullable<Awaited<ReturnType<typeof publicCall>>>;

export async function knock(request: Request, key: string, body: unknown) {
  const {name} = parseInput(z.strictObject({name: guestNameSchema}), body);
  await enforceRateLimit([
    {rule: {scope: "video.knock.ip", limit: 20, windowSeconds: 600}, subject: requestClientIp(request) ?? ""},
    {rule: {scope: "video.knock.call", limit: 30, windowSeconds: 600}, subject: readGuestLinkKey(key)?.callId ?? "invalid"},
  ], "Too many attempts to join. Wait a few minutes and try again.");
  const found = await callForKey(key);
  if (!found) throw notFound();
  const {call, callId, secret} = found;
  if (call.status !== "LIVE" && call.status !== "SCHEDULED") throw new WorkspaceError("CONFLICT", 409, "This call has ended.");
  if ((call.guestCount[0]?.count ?? 0) >= MAX_GUESTS_PER_CALL) throw new WorkspaceError("CONFLICT", 409, "This call has reached its guest limit. Ask the host for a new link.");
  const guestId = randomUUID(), status = call.waitingRoom ? "WAITING" as const : "ADMITTED" as const;
  await asServer("CreateVideoCallGuest", dc => sdk.createVideoCallGuest(dc, {organizationId: call.organizationId, callId, id: guestId, displayName: name, status: sdk.VideoCallGuestStatus[status]}));
  if (status === "WAITING") await nudgeRoom(callId);
  return {guestId, token: guestToken(secret, callId, guestId)};
}

/** A guest's place in the queue. Once admitted to a live call, it carries their room token. */
export async function guestState(key: string, rawGuestId: string, token: string | null) {
  const guestId = parseInput(idSchema, rawGuestId);
  const found = await callForKey(key);
  if (!found || !token || !guestTokenValid(found.secret, found.callId, guestId, token)) throw notFound();
  const {call, callId} = found;
  const {guest} = await asServer("VideoCallGuestForServer", dc => sdk.videoCallGuestForServer(dc, {organizationId: call.organizationId, callId, guestId}));
  if (!guest) throw notFound();
  if (Date.now() - Date.parse(guest.lastSeenAt) > 10_000) await asServer("TouchVideoCallGuest", dc => sdk.touchVideoCallGuest(dc, {organizationId: call.organizationId, guestId}));
  const live = call.status === "LIVE";
  return {
    status: guest.status, callStatus: call.status,
    connection: live && guest.status === "ADMITTED" ? await connectionFor(callId, {identity: guestIdentity(guestId), name: guest.displayName, role: "GUEST"}) : null,
  };
}
export type GuestState = Awaited<ReturnType<typeof guestState>>;

/**
 * LiveKit's signed webhooks: who joined and left, and when a room closed. A
 * token outlives a removal or the end of a call by a few minutes, so everyone
 * who joins is checked again here.
 */
export async function handleWebhook(body: string, authorization: string | null) {
  const event = await verifiedWebhook(body, authorization);
  if (!event) return false;
  const callId = callIdFromRoom(event.room?.name ?? "");
  if (!callId) return true; // another application's room on the same server
  if (event.event === "room_finished") { await finishEmptyCall(callId); return true; }
  if (event.event !== "participant_joined" && event.event !== "participant_left") return true;
  const person = parseIdentity(event.participant?.identity ?? "");
  const {calls: [call]} = await asServer("VideoCallForServer", dc => sdk.videoCallForServer(dc, {id: callId}));
  if (!call || !person) return true;
  const {organizationId} = call, now = new Date().toISOString();
  if (event.event === "participant_joined") {
    if (call.status !== "LIVE") { await closeRoom(callId); return true; }
    if (person.type === "guest") {
      const {guest} = await asServer("VideoCallGuestForServer", dc => sdk.videoCallGuestForServer(dc, {organizationId, callId, guestId: person.id}));
      if (guest?.status !== "ADMITTED") { await removeFromRoom(callId, guestIdentity(person.id)); return true; }
      await asServer("SetVideoCallGuestPresence", dc => sdk.setVideoCallGuestPresence(dc, {organizationId, guestId: person.id, joinedAt: now, leftAt: null}));
    }
    return true;
  }
  if (person.type === "guest") await asServer("SetVideoCallGuestPresence", dc => sdk.setVideoCallGuestPresence(dc, {organizationId, guestId: canonicalUuid(person.id), leftAt: now}));
  else await asServer("SetVideoCallMemberLeft", dc => sdk.setVideoCallMemberLeft(dc, {organizationId, callId, membershipId: person.id}));
  return true;
}
