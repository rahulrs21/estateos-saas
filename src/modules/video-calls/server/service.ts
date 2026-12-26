import "server-only";

import { randomUUID } from "node:crypto";
import { enforceRateLimit } from "@/lib/rate-limit/server";
import { getAppOrigin } from "@/modules/auth/server/config";
import { stableUuid } from "@/modules/automations/ids";
import { asMember, asServer, isDuplicate, sdk, type Context } from "@/modules/communications/server/data";
import { idSchema, parseInput } from "@/modules/communications/server/validation";
import { RINGING_CALL_TITLE } from "@/modules/leads/distribution/notification-alerts";
import { formatLeadDate } from "@/modules/leads/format-date";
import { mapWorkspaceDataError, WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { ringDevices } from "@/modules/push/server/service";
import {
  afterEmpty, callMinutes, createCallSchema, decideGuestSchema, guestIdentity, guestLinkSchema, inviteSchema, inviteText, memberIdentity, moderateSchema, notesSchema,
  parseIdentity, PAST_PAGE, RING_SECONDS, roomName, updateCallSchema, UPCOMING_GRACE_MS, waitingGuests,
} from "../model";
import { videoConfig } from "./config";
import { guestLinkKey } from "./guest-link";
import { closeRoom, connectionFor, muteInRoom, openRoom, openRooms, removeFromRoom, requireVideoConfig } from "./livekit";

/*
 * Video calls for signed-in members (docs/VIDEO_CALLS.md). The database
 * re-checks access on every operation; a room token is issued only after it
 * agreed that this member may join this live call.
 */

type ListRow = Awaited<ReturnType<typeof loadList>>["live"][number];

function loadList(context: Context, page: number) {
  return asMember(context, "ListVideoCalls", (dc, options) => sdk.listVideoCalls(dc, {
    organizationId: context.organizationId, staleBefore: new Date(Date.now() - UPCOMING_GRACE_MS).toISOString(), limit: PAST_PAGE + 1, offset: (page - 1) * PAST_PAGE,
  }, options));
}

const nameOf = (membership: {userProfile?: {displayName: string} | null} | null | undefined) => membership?.userProfile?.displayName || "Team member";

function listItem(context: Context, row: ListRow) {
  return {
    id: canonicalUuid(row.id), kind: row.kind, title: row.title, status: row.status, scheduled: row.scheduled, startsAt: row.startsAt, durationMinutes: row.durationMinutes,
    minutes: callMinutes(row.startedAt, row.endedAt), host: nameOf(row.hostMembership), isHost: canonicalUuid(row.hostMembershipId) === canonicalUuid(context.membership.id),
    client: row.lead ? {name: row.lead.fullName, href: `/leads/${canonicalUuid(row.lead.id)}`} : row.contact ? {name: row.contact.fullName, href: `/contacts/${canonicalUuid(row.contact.id)}`} : null,
    people: row.invitees.map(entry => ({name: nameOf(entry.membership), status: entry.status})), guests: row.guests.map(guest => guest.displayName),
  };
}
export type VideoCallListItem = ReturnType<typeof listItem>;

export async function listCalls(context: Context, query: Record<string, string>) {
  const page = /^[1-9]\d{0,2}$/.test(query.page ?? "1") ? Number(query.page ?? 1) : 1;
  let data = await loadList(context, page);
  if (await reconcile(context.organizationId, data.live)) data = await loadList(context, page);
  return {
    configured: videoConfig().config !== null, me: canonicalUuid(context.membership.id), page, hasMore: data.past.length > PAST_PAGE,
    live: data.live.map(row => listItem(context, row)), upcoming: data.upcoming.map(row => listItem(context, row)), past: data.past.slice(0, PAST_PAGE).map(row => listItem(context, row)),
  };
}
export type VideoCallsView = Awaited<ReturnType<typeof listCalls>>;

/** Live calls whose room has closed are finished here too, so a lost webhook never leaves a call "live". */
async function reconcile(organizationId: string, live: ListRow[]) {
  const old = live.filter(row => row.startedAt && Date.now() - Date.parse(row.startedAt) > 3 * 60_000);
  if (!old.length || !videoConfig().config) return false;
  try {
    const open = await openRooms(old.map(row => canonicalUuid(row.id)));
    const closed = old.filter(row => !open.has(roomName(canonicalUuid(row.id))));
    for (const row of closed) await finishEmptyCall(canonicalUuid(row.id));
    return closed.length > 0;
  } catch (error) {
    console.warn(JSON.stringify({event: "video.reconcile_failed", organizationId, name: error instanceof Error ? error.name : "Error"}));
    return false;
  }
}

/** The last person left (or the room closed): the call ends, or a planned one waits for its time again. */
export async function finishEmptyCall(callId: string) {
  const {calls: [call]} = await asServer("VideoCallForServer", dc => sdk.videoCallForServer(dc, {id: callId}));
  if (!call || call.status !== "LIVE") return;
  if (afterEmpty(call, Date.now()) === "REOPEN") {
    await asServer("ReopenVideoCall", dc => sdk.reopenVideoCall(dc, {organizationId: call.organizationId, id: callId}));
    return;
  }
  try {
    await asServer("FinishVideoCall", dc => sdk.finishVideoCall(dc, {organizationId: call.organizationId, id: callId, actorUid: call.createdByUid, hasLead: Boolean(call.leadId), leadId: call.leadId ?? null, minutes: callMinutes(call.startedAt, Date.now())}));
  } catch (error) { if (!(error instanceof WorkspaceError) || error.status !== 409) throw error; /* already ended */ }
}

export async function subjectCalls(context: Context, query: Record<string, string>) {
  const leadId = query.leadId ? parseInput(idSchema, query.leadId) : undefined, contactId = query.contactId ? parseInput(idSchema, query.contactId) : undefined;
  if (Boolean(leadId) === Boolean(contactId)) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose a lead or a contact.");
  // An absent filter is ignored; an explicit null would match nothing.
  const data = await asMember(context, "ListSubjectVideoCalls", (dc, options) => sdk.listSubjectVideoCalls(dc, {organizationId: context.organizationId, ...(leadId ? {leadId} : {contactId})}, options));
  return {configured: videoConfig().config !== null, me: canonicalUuid(context.membership.id), calls: data.calls.map(row => listItem(context, row))};
}
export type SubjectVideoCallsView = Awaited<ReturnType<typeof subjectCalls>>;

async function loadCall(context: Context, rawId: string) {
  const id = parseInput(idSchema, rawId);
  const {call, me} = await asMember(context, "GetVideoCall", (dc, options) => sdk.getVideoCall(dc, {organizationId: context.organizationId, id}, options));
  if (!call || !me) throw new WorkspaceError("NOT_FOUND", 404, "This video call was not found, or you are not invited to it.");
  const isHost = canonicalUuid(call.hostMembershipId) === canonicalUuid(me.id);
  return {id, call, me, isHost, canManage: isHost || (call.kind === "CLIENT" && (me.role === "OWNER" || me.role === "ADMIN"))};
}

export async function getCall(context: Context, rawId: string) {
  const {id, call, isHost, canManage, me} = await loadCall(context, rawId);
  const {config} = videoConfig();
  const company = context.organization.name;
  const open = call.status === "SCHEDULED" || call.status === "LIVE";
  const link = config && open && call.guestAccess ? `${getAppOrigin()}/call/${guestLinkKey(config.apiSecret, id, call.guestLinkVersion)}` : null;
  return {
    id, kind: call.kind, title: call.title, status: call.status, scheduled: call.scheduled, startsAt: call.startsAt, durationMinutes: call.durationMinutes, agenda: call.agenda ?? null, notes: call.notes ?? null,
    startedAt: call.startedAt ?? null, endedAt: call.endedAt ?? null, minutes: callMinutes(call.startedAt, call.endedAt), revision: call.revision, waitingRoom: call.waitingRoom, guestAccess: call.guestAccess,
    configured: config !== null, isHost, canManage, me: {membershipId: canonicalUuid(me.id), name: nameOf(me)},
    host: {membershipId: canonicalUuid(call.hostMembershipId), name: nameOf(call.hostMembership)},
    client: call.lead ? {name: call.lead.fullName, href: `/leads/${canonicalUuid(call.lead.id)}`} : call.contact ? {name: call.contact.fullName, href: `/contacts/${canonicalUuid(call.contact.id)}`} : null,
    invitees: call.invitees.map(row => ({membershipId: canonicalUuid(row.membershipId), name: nameOf(row.membership), status: row.status, ringing: row.status === "INVITED" && Boolean(row.ringUntil) && Date.parse(row.ringUntil!) > Date.now(), joinedAt: row.joinedAt ?? null, leftAt: row.leftAt ?? null})),
    guests: call.guests.filter(row => row.status === "ADMITTED" || row.status === "REMOVED").map(row => ({id: canonicalUuid(row.id), name: row.displayName, status: row.status, joinedAt: row.joinedAt ?? null, leftAt: row.leftAt ?? null})),
    waiting: call.status === "LIVE" ? waitingGuests(call.guests, Date.now()).map(row => ({id: canonicalUuid(row.id), name: row.displayName})) : [],
    link, inviteText: link ? inviteText({company, title: call.title, when: call.scheduled ? formatLeadDate(call.startsAt, true) : null, link}) : null,
  };
}
export type VideoCallView = Awaited<ReturnType<typeof getCall>>;

export async function createCall(context: Context, body: unknown) {
  const input = parseInput(createCallSchema, body);
  requireVideoConfig();
  await enforceRateLimit([{rule: {scope: "video.create.member", limit: 20, windowSeconds: 600}, subject: context.membership.id}], "You are starting video calls too quickly. Wait a moment and try again.");
  const id = stableUuid("video-call", context.organizationId, context.membership.id, input.requestId);
  const scheduled = Boolean(input.startsAt), now = new Date().toISOString();
  if (!scheduled) await openRoom(id); // before the record, so a call is never "live" without a room
  try {
    await sdk.createVideoCall(context.request.dc, {
      organizationId: context.organizationId, id, kind: sdk.VideoCallKind[input.kind], title: input.title, hasLead: Boolean(input.leadId), leadId: input.leadId ?? null, hasContact: Boolean(input.contactId), contactId: input.contactId ?? null,
      scheduled, status: scheduled ? sdk.VideoCallStatus.SCHEDULED : sdk.VideoCallStatus.LIVE, startsAt: scheduled ? new Date(input.startsAt!).toISOString() : now, startedAt: scheduled ? null : now,
      durationMinutes: input.durationMinutes, agenda: input.agenda ?? null, waitingRoom: input.waitingRoom, recordStart: Boolean(input.leadId) && !scheduled,
    }, context.request.options);
  } catch (error) {
    if (isDuplicate(error)) return {id, duplicate: true, notInvited: 0};
    if (!scheduled) await closeRoom(id).catch(() => undefined);
    throw mapWorkspaceDataError(error);
  }
  return {id, duplicate: false, notInvited: await invite(context, {id, title: input.title, startsAt: scheduled ? input.startsAt! : null}, input.inviteeIds)};
}

/** Invites each colleague; a live call also rings. Returns how many could not be invited (the call itself stands). */
async function invite(context: Context, call: {id: string; title: string; startsAt: string | null}, membershipIds: string[]) {
  const me = context.profile.displayName || "A colleague";
  const ringUntil = call.startsAt ? null : new Date(Date.now() + RING_SECONDS * 1000).toISOString(), rung: {membershipId: string; notificationId: string}[] = [];
  let failed = 0;
  for (const membershipId of new Set(membershipIds.map(canonicalUuid))) {
    if (membershipId === canonicalUuid(context.membership.id)) continue;
    const notificationId = randomUUID();
    try {
      await asMember(context, "InviteToVideoCall", (dc, options) => sdk.inviteToVideoCall(dc, {
        organizationId: context.organizationId, callId: call.id, membershipId, ringUntil, notificationId,
        notificationTitle: call.startsAt ? "Invited to a video call" : RINGING_CALL_TITLE, notificationBody: `${me}: ${call.title}${call.startsAt ? `, ${formatLeadDate(call.startsAt, true)} (Dubai time)` : ""}`.slice(0, 500),
      }, options));
      rung.push({membershipId, notificationId});
    } catch (error) { failed++; if (!(error instanceof WorkspaceError) || error.status >= 500) console.warn(JSON.stringify({event: "video.invite_failed", code: error instanceof WorkspaceError ? error.code : "UNKNOWN"})); }
  }
  if (ringUntil) await ringDevices(rung, {organizationId: canonicalUuid(context.organizationId), callId: canonicalUuid(call.id), from: me, ringUntil});
  return failed;
}

export async function inviteColleagues(context: Context, rawId: string, body: unknown) {
  const {membershipIds} = parseInput(inviteSchema, body);
  const {id, call} = await loadCall(context, rawId);
  if (call.status !== "LIVE" && call.status !== "SCHEDULED") throw new WorkspaceError("CONFLICT", 409, "This video call has ended.");
  await enforceRateLimit([{rule: {scope: "video.invite.member", limit: 40, windowSeconds: 600}, subject: context.membership.id}], "You are inviting people too quickly. Wait a moment and try again.");
  const failed = await invite(context, {id, title: call.title, startsAt: call.status === "SCHEDULED" ? call.startsAt : null}, membershipIds);
  if (failed === new Set(membershipIds).size) throw new WorkspaceError("CONFLICT", 409, "Your colleague could not be invited. Reload the call and try again.");
  return {failed};
}

export async function joinCall(context: Context, rawId: string) {
  requireVideoConfig();
  const {id, call, me, isHost} = await loadCall(context, rawId);
  if (call.status === "ENDED" || call.status === "CANCELLED") throw new WorkspaceError("CONFLICT", 409, call.status === "ENDED" ? "This video call has ended." : "This video call was cancelled.");
  await openRoom(id);
  if (call.status === "SCHEDULED") {
    try {
      await asMember(context, "StartVideoCall", (dc, options) => sdk.startVideoCall(dc, {organizationId: context.organizationId, id, hasLead: Boolean(call.leadId), leadId: call.leadId ?? null}, options));
    } catch (error) { if (!(error instanceof WorkspaceError) || error.status !== 409) throw error; /* a colleague started it at the same moment; the next check decides */ }
  }
  if (!isHost) await asMember(context, "JoinVideoCall", (dc, options) => sdk.joinVideoCall(dc, {organizationId: context.organizationId, id}, options));
  else if ((await loadCall(context, id)).call.status !== "LIVE") throw new WorkspaceError("CONFLICT", 409, "This video call has ended.");
  return {connection: await connectionFor(id, {identity: memberIdentity(canonicalUuid(me.id)), name: nameOf(me), role: isHost ? "HOST" : "MEMBER"}), call: await getCall(context, id)};
}
export type JoinedCall = Awaited<ReturnType<typeof joinCall>>;

export async function ringingCalls(context: Context) {
  if (!videoConfig().config) return []; // every open tab asks this regularly
  const {ringing} = await asMember(context, "ListRingingVideoCalls", (dc, options) => sdk.listRingingVideoCalls(dc, {organizationId: context.organizationId}, options));
  return ringing.map(row => ({id: canonicalUuid(row.call.id), title: row.call.title, kind: row.call.kind, from: nameOf(row.call.hostMembership), client: row.call.lead?.fullName ?? row.call.contact?.fullName ?? null, ringUntil: row.ringUntil!}));
}
export type RingingCall = Awaited<ReturnType<typeof ringingCalls>>[number];

export async function declineCall(context: Context, rawId: string) {
  const callId = parseInput(idSchema, rawId);
  await asMember(context, "DeclineVideoCall", (dc, options) => sdk.declineVideoCall(dc, {organizationId: context.organizationId, callId}, options));
  return {id: callId};
}

export async function updateCall(context: Context, rawId: string, body: unknown) {
  const id = parseInput(idSchema, rawId), input = parseInput(updateCallSchema, body);
  await asMember(context, "UpdateVideoCall", (dc, options) => sdk.updateVideoCall(dc, {
    organizationId: context.organizationId, id, expectedRevision: input.expectedRevision, title: input.title, startsAt: new Date(input.startsAt).toISOString(), durationMinutes: input.durationMinutes, agenda: input.agenda ?? null, waitingRoom: input.waitingRoom,
  }, options));
  return {id};
}

export async function cancelCall(context: Context, rawId: string) {
  const id = parseInput(idSchema, rawId);
  await asMember(context, "CancelVideoCall", (dc, options) => sdk.cancelVideoCall(dc, {organizationId: context.organizationId, id}, options));
  return {id};
}

export async function saveNotes(context: Context, rawId: string, body: unknown) {
  const id = parseInput(idSchema, rawId), {notes} = parseInput(notesSchema, body);
  await asMember(context, "SaveVideoCallNotes", (dc, options) => sdk.saveVideoCallNotes(dc, {organizationId: context.organizationId, id, notes}, options));
  return {id};
}

export async function setGuestLink(context: Context, rawId: string, body: unknown) {
  const id = parseInput(idSchema, rawId), input = parseInput(guestLinkSchema, body);
  await asMember(context, "SetVideoCallGuestLink", (dc, options) => sdk.setVideoCallGuestLink(dc, {organizationId: context.organizationId, id, guestAccess: input.guestAccess, waitingRoom: input.waitingRoom, replaceBy: input.replace ? 1 : 0}, options));
  return getCall(context, id);
}

export async function decideGuest(context: Context, rawId: string, rawGuestId: string, body: unknown) {
  const callId = parseInput(idSchema, rawId), guestId = parseInput(idSchema, rawGuestId), {decision} = parseInput(decideGuestSchema, body);
  if (decision === "REMOVE") {
    await asMember(context, "RemoveVideoCallGuest", (dc, options) => sdk.removeVideoCallGuest(dc, {organizationId: context.organizationId, callId, guestId}, options));
    await removeFromRoom(callId, guestIdentity(guestId));
  } else {
    await asMember(context, "DecideVideoCallGuest", (dc, options) => sdk.decideVideoCallGuest(dc, {organizationId: context.organizationId, callId, guestId, status: sdk.VideoCallGuestStatus[decision === "ADMIT" ? "ADMITTED" : "DENIED"]}, options));
  }
  return {id: guestId};
}

/** Mute or remove someone in the room: the host, or an owner or administrator on a client call. */
export async function moderate(context: Context, rawId: string, body: unknown) {
  const input = parseInput(moderateSchema, body), person = parseIdentity(input.identity);
  if (!person) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose someone in the call.");
  const {id, canManage} = await loadCall(context, rawId);
  if (!canManage) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only the host can do this.");
  if (input.action === "MUTE") await muteInRoom(id, input.identity);
  else if (person.type === "guest") await decideGuest(context, id, person.id, {decision: "REMOVE"});
  else await removeFromRoom(id, input.identity);
  return {identity: input.identity};
}

export async function endCall(context: Context, rawId: string) {
  const {id, call, canManage} = await loadCall(context, rawId);
  if (!canManage) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only the host can end the call for everyone.");
  if (call.status === "LIVE") await asMember(context, "EndVideoCall", (dc, options) => sdk.endVideoCall(dc, {organizationId: context.organizationId, id, hasLead: Boolean(call.leadId), leadId: call.leadId ?? null, minutes: callMinutes(call.startedAt, Date.now())}, options));
  await closeRoom(id);
  return {id};
}
