import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays, addMonths, asBusy, busyBlockSchema, clockMinutes, closedHours, dayKey, dayStart, DAY, DEFAULT_WEEK, HOUR, isDayKey, lanes, lengthLabel, minuteOfDay, moveViewingSchema, onDay, overlaps, periodLabel,
  readCalendarQuery, snapToQuarter, step, viewDays, viewingMinutes, weekday, weekStart, workingHoursSchema, workingWeek, type CalendarEntry,
} from "../src/modules/calendar/model";
import { assigneeField } from "../src/modules/calendar/assignees";
import { CLASH_WORDS, outsideHours, timeWarning } from "../src/modules/calendar/model";
import { visibleEntries } from "../src/modules/calendar/redact";

test("a day is a Dubai day, whatever the computer's own time zone", () => {
  assert.equal(dayKey(Date.parse("2026-12-31T19:59:59Z")), "2026-12-31");
  assert.equal(dayKey(Date.parse("2026-12-31T20:00:00Z")), "2027-01-01", "midnight in Dubai is 8 PM UTC");
  assert.equal(new Date(dayStart("2027-01-01")).toISOString(), "2026-12-31T20:00:00.000Z");
  assert.equal(minuteOfDay(Date.parse("2026-12-31T05:30:00Z")), 9 * 60 + 30);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("weeks start on Monday and a month is whole weeks around it", () => {
  assert.equal(weekday("2026-12-31"), 3); // Thursday
  assert.equal(weekStart("2026-12-31"), "2026-12-28");
  assert.equal(weekStart("2027-01-03"), "2026-12-28", "Sunday belongs to the week that began on Monday");
  assert.deepEqual(viewDays("day", "2026-12-31"), ["2026-12-31"]);
  assert.deepEqual([viewDays("week", "2026-12-31")[0], viewDays("week", "2026-12-31").at(-1)], ["2026-12-28", "2027-01-03"]);
  const december = viewDays("month", "2026-12-15");
  assert.equal(december.length, 35); assert.equal(december[0], "2026-11-30"); assert.equal(december.at(-1), "2027-01-03");
  assert.equal(viewDays("month", "2027-02-10").length, 28, "February 2027 is exactly four weeks");
  assert.equal(viewDays("month", "2027-05-10").length, 42);
});

test("moving between periods keeps the day, or the last day of a shorter month", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2026-12-31", 1), "2027-01-31");
  assert.equal(addMonths("2027-01-15", -1), "2026-12-15");
  assert.equal(step("day", "2026-12-31", 1), "2027-01-01");
  assert.equal(step("week", "2026-12-31", -1), "2026-12-24");
  assert.equal(step("month", "2026-12-31", -1), "2026-11-30");
  assert.equal(periodLabel("month", "2026-12-31"), "December 2026");
  assert.equal(periodLabel("week", "2026-12-31"), "28 Dec 2026 – 3 Jan 2027");
  assert.equal(periodLabel("week", "2026-12-10"), "7 – 13 Dec 2026");
  assert.equal(periodLabel("day", "2026-12-31"), "Thursday 31 December 2026");
});

test("the page's address never breaks the page", () => {
  const me = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual(readCalendarQuery({}, "2026-12-31"), { view: "week", date: "2026-12-31", people: [] });
  assert.deepEqual(readCalendarQuery({ view: "month", date: "2027-02-10", people: `${me},${me},nonsense` }, "2026-12-31"), { view: "month", date: "2027-02-10", people: [me] });
  assert.equal(readCalendarQuery({ view: "year", date: "2027-02-31" }, "2026-12-31").date, "2026-12-31");
  assert.equal(readCalendarQuery({ people: Array.from({ length: 9 }, (_, index) => me.replace(/1$/, String(index))).join(",") }, "2026-12-31").people.length, 6);
  for (const bad of ["2027-13-01", "2027-02-29", "yesterday", "", null, "1999-01-01"]) assert.equal(isDayKey(bad), false);
});

test("two appointments that only touch do not overlap", () => {
  const at = (from: number, to: number) => ({ start: from * HOUR, end: to * HOUR });
  assert.equal(overlaps(at(9, 10), at(10, 11)), false);
  assert.equal(overlaps(at(9, 10.25), at(10, 11)), true);
  assert.equal(overlaps(at(9, 12), at(10, 11)), true);
});

test("an older viewing without a length counts as an hour", () => {
  assert.equal(viewingMinutes(null), 60); assert.equal(viewingMinutes(undefined), 60); assert.equal(viewingMinutes(30), 30);
  assert.equal(lengthLabel(90), "1 hour 30 minutes"); assert.equal(lengthLabel(60), "1 hour"); assert.equal(lengthLabel(45), "45 minutes"); assert.equal(lengthLabel(240), "4 hours");
});

test("a busy time carries the person and the times, and nothing else", () => {
  const entry: CalendarEntry = { id: "viewing-secret", kind: "VIEWING", memberId: "m1", start: 1, end: 2, title: "Aisha Khan", detail: "DXB-101", href: "/leads/secret",
    viewing: { id: "secret", leadId: "secret", updatedAt: "x", minutes: 60, confirmation: "PENDING", movable: true, property: "DXB-101", propertyId: "secret", notes: "secret" } };
  assert.deepEqual(asBusy(entry, 4), { id: "busy-4", kind: "BUSY", memberId: "m1", start: 1, end: 2, title: "Busy" });
  assert.doesNotMatch(JSON.stringify(asBusy(entry, 4)), /secret|Aisha|DXB/);
});

test("an entry over midnight is cut to each day it touches", () => {
  const start = dayStart("2026-12-31") + 22 * HOUR, entry = { start, end: start + 4 * HOUR };
  assert.deepEqual(onDay(entry, "2026-12-31"), { from: 1320, to: 1440 });
  assert.deepEqual(onDay(entry, "2027-01-01"), { from: 0, to: 120 });
  assert.equal(onDay(entry, "2027-01-02"), null);
  assert.equal(onDay({ start: dayStart("2026-12-30"), end: dayStart("2026-12-31") }, "2026-12-31"), null, "ending at midnight does not reach the next day");
});

test("overlapping entries sit side by side, and later ones get the full width back", () => {
  const placed = lanes([{ id: "a", from: 540, to: 600 }, { id: "b", from: 570, to: 630 }, { id: "c", from: 600, to: 660 }, { id: "d", from: 700, to: 760 }]);
  const of = (id: string) => { const item = placed.find(entry => entry.id === id)!; return [item.lane, item.lanes]; };
  assert.deepEqual(of("a"), [0, 2]); assert.deepEqual(of("b"), [1, 2]); assert.deepEqual(of("c"), [0, 2], "it takes the place a left free");
  assert.deepEqual(of("d"), [0, 1]);
  assert.equal(snapToQuarter(547), 540); assert.equal(snapToQuarter(554), 555); assert.equal(snapToQuarter(-20), 0); assert.equal(snapToQuarter(1440), 1425);
});

test("working hours start as Monday to Saturday, 9 AM to 6 PM", () => {
  assert.equal(DEFAULT_WEEK.length, 7); assert.equal(DEFAULT_WEEK[6], null); assert.deepEqual(DEFAULT_WEEK[5], { start: "09:00", end: "18:00" });
  assert.deepEqual(workingWeek(null), DEFAULT_WEEK); assert.deepEqual(workingWeek([{ start: "x" }]), DEFAULT_WEEK, "something unreadable never breaks the page");
  assert.deepEqual(closedHours(DEFAULT_WEEK, "2026-12-31"), [{ from: 0, to: 540 }, { from: 1080, to: 1440 }]);
  assert.deepEqual(closedHours(DEFAULT_WEEK, "2027-01-03"), [{ from: 0, to: 1440 }], "Sunday is a day off");
  const late = DEFAULT_WEEK.map(() => ({ start: "00:00", end: "24:00" }));
  assert.deepEqual(closedHours(late, "2026-12-31"), []);
  assert.equal(clockMinutes("24:00"), 1440);
  assert.equal(workingHoursSchema.safeParse({ week: DEFAULT_WEEK }).success, true);
  for (const week of [DEFAULT_WEEK.slice(1), [...DEFAULT_WEEK.slice(1), { start: "18:00", end: "09:00" }], [...DEFAULT_WEEK.slice(1), { start: "9am", end: "18:00" }]]) assert.equal(workingHoursSchema.safeParse({ week }).success, false);
});

test("a viewing moves only into the coming year and lasts 15 minutes to 4 hours", () => {
  const soon = new Date(Date.now() + DAY).toISOString(), base = { scheduledAt: soon, durationMinutes: 60, expectedUpdatedAt: soon };
  assert.equal(moveViewingSchema.parse(base).acceptClash, false, "a clash is never accepted unless the person says so");
  for (const change of [{ scheduledAt: new Date(Date.now() - 1000).toISOString() }, { scheduledAt: new Date(Date.now() + 366 * DAY).toISOString() }, { durationMinutes: 10 }, { durationMinutes: 241 }, { durationMinutes: 30.5 }, { leadId: "x" }]) assert.equal(moveViewingSchema.safeParse({ ...base, ...change }).success, false);
});

test("busy time ends after it starts, is not over yet and is at most 31 days", () => {
  const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
  assert.equal(busyBlockSchema.parse({ title: "  ", startsAt: at(1), endsAt: at(2) }).title, null);
  assert.equal(busyBlockSchema.safeParse({ startsAt: at(-1), endsAt: at(1) }).success, true, "time off that already began can still be added");
  for (const [startsAt, endsAt] of [[at(2), at(1)], [at(1), at(1)], [at(-2), at(-1)], [at(1), at(33)], [at(366), at(367)]]) assert.equal(busyBlockSchema.safeParse({ startsAt, endsAt }).success, false);
});

// ---------------------------------------------------------------- who sees what
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, ME = id(1), COLLEAGUE = id(2), OTHER = id(3);
const viewing = (memberId: string, leadUid: string | null, propertyUid: string | null, extra = {}) => ({
  id: id(50), leadId: id(51), lead: { fullName: "Aisha Khan", assignedMembership: leadUid ? { userProfileUid: leadUid } : null }, propertyId: id(52),
  property: { propertyReference: "DXB-101", community: "Marina", project: null, assignedMembership: propertyUid ? { userProfileUid: propertyUid } : null },
  scheduledAt: "2026-12-31T08:00:00Z", durationMinutes: null, status: "SCHEDULED", customerConfirmation: "PENDING", assignedMembershipId: memberId, updatedAt: "u1", ...extra,
});
const period = (parts: Record<string, unknown>) => ({ viewings: [], meetings: [], videoCalls: [], ownBlocks: [], busyBlocks: [], ...parts }) as unknown as Parameters<typeof visibleEntries>[2];
const viewer = (role: "OWNER" | "ADMIN" | "MANAGER" | "AGENT") => ({ membershipId: ME, uid: "me", role });
const meeting = { id: id(60), title: "Salary review", startsAt: "2026-12-31T09:00:00Z", endsAt: "2026-12-31T10:00:00Z", status: "SCHEDULED", organizerMembershipId: COLLEAGUE, lead: { fullName: "Aisha Khan" }, contact: null, attendees: [{ membershipId: OTHER }] };
const call = (kind: "TEAM" | "CLIENT", guests: string[]) => ({ id: id(70), kind, title: "Board call", startsAt: "2026-12-31T11:00:00Z", durationMinutes: 30, status: "SCHEDULED", hostMembershipId: COLLEAGUE, lead: null, contact: null, invitees: guests.map(membershipId => ({ membershipId })) });

test("an agent or a manager sees a colleague's appointments only as busy", () => {
  const data = period({ viewings: [viewing(COLLEAGUE, "colleague", "colleague")], meetings: [meeting], videoCalls: [call("CLIENT", []), call("TEAM", [])], busyBlocks: [{ membershipId: COLLEAGUE, startsAt: "2026-12-31T13:00:00Z", endsAt: "2026-12-31T14:00:00Z" }] });
  for (const role of ["AGENT", "MANAGER"] as const) {
    const entries = visibleEntries(viewer(role), [ME, COLLEAGUE], data);
    assert.equal(entries.length, 5);
    for (const entry of entries) assert.deepEqual(Object.keys(entry).sort(), ["end", "id", "kind", "memberId", "start", "title"]);
    assert.doesNotMatch(JSON.stringify(entries), /Aisha|DXB|Salary|Board|00000000005|00000000006|00000000007/, "no name, title or ID of what is hidden");
  }
  // Even the colleague's lead being the agent's own does not open the colleague's diary.
  assert.equal(visibleEntries(viewer("AGENT"), [COLLEAGUE], period({ viewings: [viewing(COLLEAGUE, "me", "me")] }))[0]!.kind, "BUSY");
});

test("an owner sees colleagues' appointments, but not private busy time or a team call they are not in", () => {
  const data = period({ viewings: [viewing(COLLEAGUE, "colleague", "colleague")], meetings: [meeting], videoCalls: [call("TEAM", [OTHER])], busyBlocks: [{ membershipId: COLLEAGUE, startsAt: "2026-12-31T13:00:00Z", endsAt: "2026-12-31T14:00:00Z" }] });
  const entries = visibleEntries(viewer("OWNER"), [COLLEAGUE], data);
  assert.deepEqual(entries.map(entry => entry.kind), ["VIEWING", "MEETING", "BUSY", "BUSY"]);
  assert.equal(entries[0]!.title, "Aisha Khan"); assert.equal(entries[0]!.detail, "DXB-101, Marina"); assert.equal(entries[0]!.viewing!.movable, true); assert.equal(entries[0]!.end - entries[0]!.start, HOUR);
  assert.doesNotMatch(JSON.stringify(entries), /Board/);
  assert.equal(visibleEntries(viewer("OWNER"), [COLLEAGUE], period({ videoCalls: [call("TEAM", [ME])] }))[0]!.kind, "VIDEO_CALL", "invited, so it is theirs to see");
  assert.equal(visibleEntries(viewer("ADMIN"), [COLLEAGUE], period({ videoCalls: [call("CLIENT", [])] }))[0]!.kind, "VIDEO_CALL");
});

test("one meeting appears once for each chosen person in it", () => {
  const entries = visibleEntries(viewer("ADMIN"), [COLLEAGUE, OTHER], period({ meetings: [meeting] }));
  assert.deepEqual(entries.map(entry => entry.memberId).sort(), [COLLEAGUE, OTHER]); assert.equal(new Set(entries.map(entry => entry.id)).size, 2);
  assert.equal(visibleEntries(viewer("AGENT"), [ME, COLLEAGUE], period({ meetings: [{ ...meeting, attendees: [{ membershipId: ME }] }] })).filter(entry => entry.kind === "MEETING").length, 1, "in full for the agent, busy for the colleague");
});

test("an agent keeps an appointment whose lead or property went to a colleague, without its details", () => {
  const only = (leadUid: string | null, propertyUid: string | null, extra = {}) => visibleEntries(viewer("AGENT"), [ME], period({ viewings: [viewing(ME, leadUid, propertyUid, extra)] }))[0]!;
  assert.equal(only("me", "me").viewing!.movable, true); assert.equal(only("me", "me").title, "Aisha Khan");
  const lost = only("colleague", "me");
  assert.equal(lost.title, "Viewing"); assert.equal(lost.href, undefined); assert.equal(lost.viewing!.leadId, null); assert.equal(lost.viewing!.movable, false); assert.doesNotMatch(JSON.stringify(lost), /Aisha/);
  const property = only("me", null);
  assert.equal(property.viewing!.movable, false); assert.doesNotMatch(JSON.stringify(property), /DXB/);
  assert.equal(only("me", "me", { status: "COMPLETED" }).viewing!.movable, false, "a finished viewing does not move");
});

test("the lead's agent stays in the list with nobody chosen when they can't take the property", () => {
  const owner = { id: "owner", role: "OWNER", name: "Rahul" }, agent = { id: "agent", role: "AGENT", name: "Bany Cart" };
  const data = { viewingAssignees: [owner, agent], leadAssignedMembershipId: "agent" } as Parameters<typeof assigneeField>[0];
  assert.deepEqual(assigneeField(data, "agent"), { choices: [owner, agent], unavailable: null, initial: "agent" });
  for (const propertyAssignee of [null, undefined, "colleague"]) assert.deepEqual(assigneeField(data, propertyAssignee), { choices: [owner], unavailable: agent, initial: "" }, "another property, another answer");
  assert.equal(assigneeField(data, null, "owner").initial, "", "a calendar column chooses nobody for them either");
  assert.equal(assigneeField(data, "agent", "owner").initial, "owner");
  assert.equal(assigneeField({ ...data, leadAssignedMembershipId: null }, null).initial, "owner", "a lead without an agent keeps the first choice");
  assert.deepEqual(assigneeField({ ...data, leadAssignedMembershipId: "manager" }, null), { choices: [owner], unavailable: null, initial: "" }, "a lead held by someone who can't take viewings");
  assert.deepEqual(assigneeField({ viewingAssignees: [agent], leadAssignedMembershipId: "agent" } as typeof data, null), { choices: [], unavailable: agent, initial: "" });
});

test("a viewing may start as the day opens and end as it closes, in Dubai time", () => {
  const at = (day: string, time: string) => Date.parse(`${day}T${time}:00+04:00`), monday = "2027-01-04", why = "outside the agent's working hours (9:00 AM to 6:00 PM)";
  for (const [time, minutes, expected] of [["09:00", 60, null], ["08:59", 60, why], ["17:00", 60, null], ["17:01", 60, why], ["17:30", 60, why], ["18:00", 15, why], ["18:20", 60, why], ["14:00", 240, null], ["14:15", 240, why], ["23:30", 60, why], ["00:00", 60, why]] as const)
    assert.equal(outsideHours(DEFAULT_WEEK, at(monday, time), minutes), expected, `${time} for ${minutes} minutes`);
  assert.equal(outsideHours(DEFAULT_WEEK, at("2027-01-03", "10:00"), 60), "on the agent's day off");
  assert.equal(outsideHours(DEFAULT_WEEK, Date.parse("2027-01-03T20:30:00Z"), 60), why, "it is already Monday in Dubai");
  const own = DEFAULT_WEEK.map((day, index) => index === 0 ? { start: "12:00", end: "20:30" } : day);
  assert.equal(outsideHours(own, at(monday, "19:30"), 60), null); assert.match(outsideHours(own, at(monday, "11:45"), 60)!, /12:00 PM to 8:30 PM/);
});

test("a clash and the working hours are one warning", () => {
  assert.equal(timeWarning(false, false, null), null);
  assert.equal(timeWarning(true, false, null), CLASH_WORDS.AGENT); assert.equal(timeWarning(false, true, null), CLASH_WORDS.PROPERTY);
  assert.equal(timeWarning(false, false, "on the agent's day off"), "This time is on the agent's day off.");
  assert.equal(timeWarning(true, true, "on the agent's day off"), "The agent is busy at this time, and the property already has a viewing then. It is also on the agent's day off.");
});

test("notes are for people who see the whole viewing", () => {
  const notes = (role: "OWNER" | "ADMIN" | "MANAGER" | "AGENT", memberId: string, leadUid: string, propertyUid: string, viewingNotes: string | null = " Ask for the key \n") =>
    visibleEntries(viewer(role), [memberId], period({ viewings: [viewing(memberId, leadUid, propertyUid, { viewingNotes })] }))[0]!;
  for (const entry of [notes("OWNER", COLLEAGUE, "colleague", "colleague"), notes("ADMIN", COLLEAGUE, "colleague", "colleague"), notes("AGENT", ME, "me", "me")]) assert.equal(entry.viewing?.notes, "Ask for the key");
  for (const entry of [notes("AGENT", ME, "colleague", "me"), notes("AGENT", ME, "me", "colleague"), notes("AGENT", COLLEAGUE, "colleague", "colleague"), notes("MANAGER", COLLEAGUE, "colleague", "colleague")]) assert.doesNotMatch(JSON.stringify(entry), /Ask for the key/);
  assert.equal(notes("OWNER", COLLEAGUE, "colleague", "colleague", "  ").viewing?.notes, null);
});
