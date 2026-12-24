import { z } from "zod";

import { MEETING_PROVIDERS, MEETING_STATUSES, meetingLinkProblem, needsLink, type MeetingProvider } from "../communications/meetings";
import type { CallSubject } from "./calls";

/**
 * Meetings on the phone (docs/COMMUNICATION_HUB.md#meetings), through the web's own endpoints
 * (/api/communications/meetings...). Who sees or changes a meeting stays the server's decision
 * (`canEdit`: the organizer, or an owner or administrator); these schemas keep what the phone shows.
 */

const text = z.string().nullable();
const person = z.object({ id: z.string().min(1), fullName: z.string() }).nullable();
const profile = z.object({ displayName: text }).nullable();

export const mobileMeetingSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  provider: z.enum(MEETING_PROVIDERS),
  status: z.enum(MEETING_STATUSES),
  startsAt: z.string(),
  endsAt: z.string(),
  lead: person,
  contact: person,
  organizerMembership: z.object({ userProfile: profile }),
});
export type MobileMeeting = z.infer<typeof mobileMeetingSchema>;

export const MEETING_RANGES = ["UPCOMING", "PAST", "ALL"] as const;
export type MeetingRange = (typeof MEETING_RANGES)[number];

/** GET /api/communications/meetings: upcoming soonest first, the others newest first. */
export const mobileMeetingListSchema = z.object({ meetings: z.array(mobileMeetingSchema), hasMore: z.boolean(), page: z.number().int().positive() });
export type MobileMeetingList = z.infer<typeof mobileMeetingListSchema>;

const point = z.object({ text: z.string(), verified: z.boolean() });
const points = z.array(point);

/** What Claude drew from the notes, after EstateOS checked each point against them. */
export const meetingSummarySchema = z.object({
  reasonForCall: point.nullable(),
  requirements: points,
  locations: points,
  budget: point.nullable(),
  preferences: points,
  questions: points,
  agreements: points,
  nextSteps: points,
  suggestions: z.array(point.extend({ kind: z.string(), title: z.string() })),
  limitations: z.string(),
  unverifiedCount: z.number().int().nonnegative(),
});
export type MeetingSummary = z.infer<typeof meetingSummarySchema>;

/** GET /api/communications/meetings/attendees: who can be invited. `isYou` marks the member asking, who organizes what they schedule. */
export const meetingAttendeesSchema = z.array(z.object({ id: z.string().min(1), name: z.string(), isYou: z.boolean().default(false) }));
export type MeetingAttendee = z.infer<typeof meetingAttendeesSchema>[number];

/** GET /api/communications/meetings/[meetingId]. */
export const mobileMeetingDetailSchema = mobileMeetingSchema.extend({
  meetingUrl: text,
  location: text,
  agenda: text,
  notes: text,
  revision: z.number().int(),
  organizerMembershipId: z.string(),
  attendees: z.array(z.object({ membershipId: z.string(), membership: z.object({ userProfile: profile }) })),
  attendeeOptions: meetingAttendeesSchema,
  canEdit: z.boolean(),
  aiAnalysisEnabled: z.boolean(),
  canSummarize: z.boolean(),
  summary: meetingSummarySchema.nullable(),
  summarizedAt: text,
  summarizedBy: profile,
  /** By suggestion index: each is decided once. */
  decisions: z.record(z.string(), z.object({ status: z.enum(["ACCEPTED", "DISMISSED"]) })),
});
export type MobileMeetingDetail = z.infer<typeof mobileMeetingDetailSchema>;

export const createdMeetingSchema = z.object({ id: z.string().min(1), duplicate: z.boolean() });

/** The suggestions a follow-up on the lead settles; the others open screens only the web has. */
export const FOLLOW_UP_SUGGESTIONS: readonly string[] = ["FOLLOW_UP", "CLARIFY_BUDGET", "SHARE_PAYMENT_PLAN", "ALTERNATIVE_PROPERTY"];

export const MEETING_MINUTES = [15, 30, 45, 60, 90, 120] as const;
export const MAX_MEETING_ATTENDEES = 10;
export const MEETING_NOTES_MAX = 8000;

export interface MeetingDraft {
  title: string;
  provider: MeetingProvider;
  link: string;
  location: string;
  startsAt: string;
  minutes: number;
  agenda: string;
  attendeeIds: string[];
}

/** Why the server would refuse this meeting, in words, or null. */
export function meetingDraftProblem(draft: MeetingDraft): { field: "title" | "link"; message: string } | null {
  if (!draft.title.trim()) return { field: "title", message: "Enter a title." };
  const link = needsLink(draft.provider) ? meetingLinkProblem(draft.provider, draft.link.trim() || null) : null;
  return link ? { field: "link", message: link } : null;
}

/** A link belongs to a video meeting and a place to the others, so changing the type never makes a refusal. */
function details(draft: MeetingDraft) {
  const online = needsLink(draft.provider);
  return {
    title: draft.title.trim(),
    provider: draft.provider,
    meetingUrl: online ? draft.link.trim() || null : null,
    location: online ? null : draft.location.trim() || null,
    startsAt: draft.startsAt,
    endsAt: new Date(Date.parse(draft.startsAt) + draft.minutes * 60_000).toISOString(),
    agenda: draft.agenda.trim() || null,
  };
}

/** POST /api/communications/meetings. The request ID makes sending it twice harmless. */
export const meetingCreateRequest = (subject: CallSubject, requestId: string, draft: MeetingDraft) => ({
  requestId,
  ...(subject.kind === "LEAD" ? { leadId: subject.id } : { contactId: subject.id }),
  attendeeIds: draft.attendeeIds,
  details: details(draft),
});

/** PUT /api/communications/meetings/[meetingId]. Notes go back as they were: the server saves what it is sent. */
export const meetingUpdateRequest = (meeting: Pick<MobileMeetingDetail, "revision" | "notes">, draft: MeetingDraft) => ({
  expectedRevision: meeting.revision,
  details: details(draft),
  notes: meeting.notes,
  attendeeIds: draft.attendeeIds,
});

/** The form's values for a meeting on record. */
export function meetingDraftOf(meeting: MobileMeetingDetail): MeetingDraft {
  return {
    title: meeting.title,
    provider: meeting.provider,
    link: meeting.meetingUrl ?? "",
    location: meeting.location ?? "",
    startsAt: meeting.startsAt,
    minutes: Math.round((Date.parse(meeting.endsAt) - Date.parse(meeting.startsAt)) / 60_000),
    agenda: meeting.agenda ?? "",
    attendeeIds: meeting.attendees.map(row => row.membershipId).filter(id => id !== meeting.organizerMembershipId),
  };
}

export const customerOf = (record: Pick<MobileMeeting, "lead" | "contact">) => record.lead?.fullName ?? record.contact?.fullName ?? null;

/** For a customer's card: what is planned, soonest first, then what already took place. `meetings` is newest first. */
export function meetingsForCard(meetings: readonly MobileMeeting[], now: Date) {
  const planned = (meeting: MobileMeeting) => meeting.status === "SCHEDULED" && Date.parse(meeting.endsAt) > now.getTime();
  return [...meetings.filter(planned).reverse(), ...meetings.filter(meeting => !planned(meeting))];
}
