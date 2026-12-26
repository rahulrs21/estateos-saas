import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";
import { VIDEO_CALL_KINDS, type VideoCallKind } from "../video-calls/model";
import type { CallSubject } from "./calls";

/**
 * Video calls on the phone (docs/VIDEO_CALLS.md#phone-app), through the web's own endpoints (/api/video...).
 * Who sees, joins, runs or ends a call stays the server's decision (`isHost`, `canManage`); these
 * schemas keep what the phone shows.
 */

const text = z.string().nullable();
const status = z.enum(["SCHEDULED", "LIVE", "ENDED", "CANCELLED"]);
const kind = z.enum(VIDEO_CALL_KINDS);
const client = z.object({ name: z.string(), href: z.string() }).nullable();

export const mobileVideoCallSchema = z.object({
  id: z.string().min(1),
  kind,
  title: z.string(),
  status,
  scheduled: z.boolean(),
  startsAt: z.string(),
  durationMinutes: z.number(),
  minutes: z.number(),
  host: z.string(),
  isHost: z.boolean(),
  client,
  people: z.array(z.object({ name: z.string() })),
  guests: z.array(z.string()),
});
export type MobileVideoCall = z.infer<typeof mobileVideoCallSchema>;

/** GET /api/video/calls: live now, coming up (soonest first) and one page of past calls. */
export const mobileVideoCallListSchema = z.object({
  configured: z.boolean(),
  page: z.number().int(),
  hasMore: z.boolean(),
  live: z.array(mobileVideoCallSchema),
  upcoming: z.array(mobileVideoCallSchema),
  past: z.array(mobileVideoCallSchema),
});
export type MobileVideoCallList = z.infer<typeof mobileVideoCallListSchema>;

/** GET /api/video/subject: the calls with one lead or contact. */
export const subjectVideoCallsSchema = z.object({ configured: z.boolean(), calls: z.array(mobileVideoCallSchema) });

/** GET /api/video/calls/[callId]. */
export const mobileVideoCallDetailSchema = z.object({
  id: z.string().min(1),
  kind,
  title: z.string(),
  status,
  scheduled: z.boolean(),
  startsAt: z.string(),
  durationMinutes: z.number(),
  agenda: text,
  notes: text,
  startedAt: text,
  minutes: z.number(),
  revision: z.number().int(),
  waitingRoom: z.boolean(),
  guestAccess: z.boolean(),
  configured: z.boolean(),
  isHost: z.boolean(),
  canManage: z.boolean(),
  me: z.object({ membershipId: z.string() }),
  host: z.object({ membershipId: z.string(), name: z.string() }),
  client,
  invitees: z.array(z.object({ membershipId: z.string(), name: z.string(), status: z.string(), ringing: z.boolean(), joinedAt: text })),
  guests: z.array(z.object({ id: z.string(), name: z.string(), status: z.string(), joinedAt: text })),
  waiting: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Only while the call is open and guests may use it. */
  link: text,
  inviteText: text,
});
export type MobileVideoCallDetail = z.infer<typeof mobileVideoCallDetailSchema>;

/** POST /api/video/calls/[callId]/join: a short-lived pass to the room, never stored. */
export const joinedVideoCallSchema = z.object({ connection: z.object({ url: z.string().min(1), token: z.string().min(1) }), call: mobileVideoCallDetailSchema });
export type JoinedVideoCall = z.infer<typeof joinedVideoCallSchema>;

/** GET /api/video/ringing: calls that ring for the member now. */
export const ringingVideoCallsSchema = z.array(z.object({ id: z.string().min(1), title: z.string(), kind, from: z.string(), client: text, ringUntil: z.string() }));
export type RingingVideoCall = z.infer<typeof ringingVideoCallsSchema>[number];

export const createdVideoCallSchema = z.object({ id: z.string().min(1), duplicate: z.boolean(), notInvited: z.number().int().nonnegative() });

/** The web's address of the client's record ("/leads/<id>"), as a record the phone can open. */
export function videoClient(href: string): CallSubject | null {
  const match = /^\/(leads|contacts)\/([0-9a-f-]{32,36})$/i.exec(href);
  return match ? { kind: match[1] === "leads" ? "LEAD" : "CONTACT", id: canonicalUuid(match[2]!) } : null;
}

export interface VideoCallDraft {
  kind: VideoCallKind;
  /** Null starts the call now. */
  startsAt: string | null;
  title: string;
  client: (CallSubject & { name: string }) | null;
  inviteeIds: string[];
  durationMinutes: number;
  agenda: string;
  waitingRoom: boolean;
}

/** The name a call gets when nobody types one, as on the web. */
export const videoCallTitle = (draft: Pick<VideoCallDraft, "kind" | "client">) =>
  draft.kind === "TEAM" ? "Team call" : draft.client ? `Call with ${draft.client.name}` : "Client call";

/** POST /api/video/calls. The request ID makes sending it twice harmless; a team call never names a client. */
export function videoCallCreateRequest(requestId: string, draft: VideoCallDraft) {
  const subject = draft.kind === "CLIENT" ? draft.client : null;
  return {
    requestId,
    kind: draft.kind,
    title: (draft.title.trim() || videoCallTitle(draft)).slice(0, 160),
    leadId: subject?.kind === "LEAD" ? subject.id : null,
    contactId: subject?.kind === "CONTACT" ? subject.id : null,
    inviteeIds: draft.inviteeIds,
    startsAt: draft.startsAt,
    durationMinutes: draft.durationMinutes,
    agenda: draft.agenda.trim() || null,
    waitingRoom: draft.waitingRoom,
  };
}

/** PUT /api/video/calls/[callId]: a planned call only; the server refuses it over a newer version. */
export const videoCallUpdateRequest = (revision: number, draft: VideoCallDraft & { startsAt: string }) => ({
  expectedRevision: revision,
  title: draft.title.trim(),
  startsAt: draft.startsAt,
  durationMinutes: draft.durationMinutes,
  agenda: draft.agenda.trim() || null,
  waitingRoom: draft.waitingRoom,
});
