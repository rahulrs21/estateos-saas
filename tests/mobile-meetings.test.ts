import assert from "node:assert/strict";
import { test } from "node:test";
import {
  meetingCreateRequest, meetingDraftOf, meetingDraftProblem, meetingsForCard, meetingUpdateRequest, mobileMeetingDetailSchema, mobileMeetingListSchema, type MeetingDraft,
} from "../src/modules/mobile/meetings";
import { MEETING_PAGE_SIZE, MEETING_PROVIDERS, MEETING_UPCOMING_LIMIT, meetingInputSchema, meetingPage, meetingWindow } from "../src/modules/communications/meetings";

const id = "33333333-3333-4333-8333-333333333333";
const me = "11111111-1111-4111-8111-111111111111";
const colleague = "22222222-2222-4222-8222-222222222222";
const requestId = "44444444-4444-4444-8444-444444444444";
const LINKS: Partial<Record<string, string>> = { GOOGLE_MEET: "https://meet.google.com/abc", MICROSOFT_TEAMS: "https://teams.microsoft.com/l/x", ZOOM: "https://us02web.zoom.us/j/1", WEBEX: "https://acme.webex.com/m/1", OTHER: "https://video.example.com/r" };
const draft = (overrides: Partial<MeetingDraft> = {}): MeetingDraft => ({
  title: " Consultation ", provider: "GOOGLE_MEET", link: LINKS.GOOGLE_MEET!, location: "Marina office", startsAt: "2026-12-25T06:00:00.000Z", minutes: 45, agenda: "", attendeeIds: [], ...overrides,
});
const row = { id, title: "Consultation", provider: "ZOOM", status: "SCHEDULED", startsAt: "2026-12-25T06:00:00.000Z", endsAt: "2026-12-25T07:15:00.000Z", leadId: id, contactId: null, summarizedAt: null,
  lead: { id, fullName: "Huda" }, contact: null, organizerMembership: { id: me, userProfile: { displayName: "Omar" } } };
const detail = () => mobileMeetingDetailSchema.parse({
  ...row, attendees: [{ membershipId: me, membership: { userProfile: null } }, { membershipId: colleague, membership: { userProfile: { displayName: "Sara" } } }],
  meetingUrl: LINKS.ZOOM, location: null, agenda: null, notes: "Bring the floor plan", revision: 4, organizerMembershipId: me, attendeeOptions: [{ id: colleague, name: "Sara", role: "AGENT" }],
  canEdit: true, aiAnalysisEnabled: false, canSummarize: false, summary: null, summarizedBy: null, decisions: { 0: { status: "ACCEPTED", decidedAt: "2026-12-25T06:00:00.000Z" } },
});

test("every kind of meeting the phone's form can describe is one the server accepts", () => {
  for (const provider of MEETING_PROVIDERS) {
    const value = draft({ provider, link: LINKS[provider] ?? LINKS.ZOOM! });
    assert.equal(meetingDraftProblem(value), null, provider);
    const parsed = meetingInputSchema.safeParse(meetingCreateRequest({ kind: "LEAD", id }, requestId, value).details);
    assert.ok(parsed.success, JSON.stringify([provider, parsed.error?.issues]));
  }
});

test("a link belongs to a video meeting and a place to the others", () => {
  const online = meetingCreateRequest({ kind: "LEAD", id }, requestId, draft());
  assert.deepEqual([online.details.meetingUrl, online.details.location, online.details.title], [LINKS.GOOGLE_MEET, null, "Consultation"]);
  assert.equal(online.details.endsAt, "2026-12-25T06:45:00.000Z");
  const visit = meetingCreateRequest({ kind: "CONTACT", id }, requestId, draft({ provider: "IN_PERSON" }));
  assert.deepEqual([visit.details.meetingUrl, visit.details.location], [null, "Marina office"]);
  assert.ok("contactId" in visit && !("leadId" in visit));
});

test("the form says what the server would refuse", () => {
  assert.equal(meetingDraftProblem(draft({ title: "  " }))?.field, "title");
  for (const link of ["", "meet.google.com/abc", "http://meet.google.com/abc", "https://evil.example/meet.google.com"]) assert.equal(meetingDraftProblem(draft({ link }))?.field, "link", link);
  assert.equal(meetingDraftProblem(draft({ provider: "PHONE", link: "" })), null);
});

test("editing sends back what it did not change: the notes, an unusual length and the colleagues", () => {
  const meeting = detail();
  const value = meetingDraftOf(meeting);
  assert.equal(value.minutes, 75);
  assert.deepEqual(value.attendeeIds, [colleague]);
  const request = meetingUpdateRequest(meeting, value);
  assert.deepEqual([request.expectedRevision, request.notes, request.details.startsAt, request.details.endsAt], [4, "Bring the floor plan", row.startsAt, row.endsAt]);
  assert.ok(meetingInputSchema.safeParse(request.details).success);
});

test("a customer's card shows the next meeting first, then what already took place", () => {
  const at = (name: string, startsAt: string, status = "SCHEDULED") => ({ ...row, id: name, startsAt, endsAt: startsAt, status });
  const { meetings } = mobileMeetingListSchema.parse({ hasMore: false, page: 1, meetings: [
    at("far", "2027-01-05T06:00:00.000Z"), at("next", "2026-12-26T06:00:00.000Z"), at("off", "2026-12-25T06:00:00.000Z", "CANCELLED"), at("past", "2026-12-01T06:00:00.000Z"),
  ] });
  assert.deepEqual(meetingsForCard(meetings, new Date("2026-12-24T06:00:00.000Z")).map(meeting => meeting.id), ["next", "far", "off", "past"]);
});

test("upcoming meetings are paged soonest first, and none is lost between pages", () => {
  // The database answers newest first.
  const rows = Array.from({ length: 60 }, (_, index) => ({ startsAt: new Date(Date.UTC(2027, 0, 60 - index)).toISOString() }));
  assert.deepEqual(meetingWindow(true, 3), { limit: MEETING_UPCOMING_LIMIT, offset: 0 });
  const pages = [1, 2, 3].map(page => meetingPage(rows, true, page));
  assert.deepEqual(pages.map(page => [page.meetings.length, page.hasMore]), [[25, true], [25, true], [10, false]]);
  assert.deepEqual(pages.flatMap(page => page.meetings), [...rows].reverse());
});

test("past meetings are paged by the database, one row more telling whether there is another page", () => {
  assert.deepEqual(meetingWindow(false, 2), { limit: MEETING_PAGE_SIZE + 1, offset: MEETING_PAGE_SIZE });
  const rows = Array.from({ length: 26 }, (_, index) => ({ startsAt: new Date(Date.UTC(2026, 0, 60 - index)).toISOString() }));
  const page = meetingPage(rows, false, 2);
  assert.deepEqual([page.meetings.length, page.hasMore, page.meetings[0]], [25, true, rows[0]]);
});
