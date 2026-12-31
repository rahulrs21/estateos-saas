import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { BOOKING_DAYS, bookingAnswerSchema, bookingState, clientActionSchema, confirmedMessage, freeTimes, holdFor, HOLD_MS, inviteMessage, NOTICE_MS, publicProperty, remindFor, spokenTime, type BookingRow } from "../src/modules/calendar/booking";
import { bookingLinkKey, bookingLinkValid, readBookingLinkKey } from "../src/modules/calendar/booking-link";
import { DAY, dayKey, DEFAULT_WEEK, HOUR, MINUTE, minuteOfDay, weekday } from "../src/modules/calendar/model";
import { leadActivityActor, leadActivityDescription } from "../src/modules/leads/activity";

const now = Date.parse("2027-01-04T05:10:00Z"); // Monday 9:10 AM in Dubai
const iso = (time: number) => new Date(time).toISOString();

test("free times keep the notice, the two weeks, the working hours and Sunday off", () => {
  const times = freeTimes({ now, week: DEFAULT_WEEK, busy: [], minutes: 60 });
  assert.equal(iso(times[0]!), "2027-01-04T09:30:00.000Z", "four hours after 9:10 AM is 1:10 PM, so 1:30 PM is first");
  assert.ok(times.every(time => time >= now + NOTICE_MS && time <= now + BOOKING_DAYS * DAY));
  assert.ok(times.every(time => minuteOfDay(time) >= 9 * 60 && minuteOfDay(time) + 60 <= 18 * 60 && minuteOfDay(time) % 30 === 0));
  assert.ok(times.every(time => weekday(dayKey(time)) !== 6), "Sunday is closed");
  assert.equal(new Set(times).size, times.length);
  assert.equal(Math.max(...freeTimes({ now, week: DEFAULT_WEEK, busy: [], minutes: 240 }).map(minuteOfDay)), 14 * 60, "a long viewing ends inside working hours");
  assert.deepEqual(freeTimes({ now, week: [null, null, null, null, null, null, null], busy: [], minutes: 60 }), []);
});

test("free times leave out everything that meets a busy time, and nothing beside it", () => {
  const ten = Date.parse("2027-01-05T06:00:00Z"), busy = [{ start: ten, end: ten + HOUR }];
  const times = new Set(freeTimes({ now, week: DEFAULT_WEEK, busy, minutes: 60 }));
  for (const [offset, free] of [[-60, true], [-30, false], [0, false], [30, false], [60, true]] as const) assert.equal(times.has(ten + offset * MINUTE), free, `${offset} minutes`);
});

test("a time is held for a day at most, and the reminder comes before the asked time", () => {
  assert.equal(holdFor(now, now + 3 * DAY), now + HOLD_MS);
  assert.equal(holdFor(now, now + 5 * HOUR), now + 5 * HOUR);
  assert.equal(remindFor(now, now + 3 * DAY), now + HOLD_MS);
  assert.equal(remindFor(now, now + 5 * HOUR), now + 3 * HOUR);
  assert.equal(remindFor(now, now + HOUR), now);
});

test("the booked viewing decides over the request", () => {
  const viewing = (status: string, start: number) => ({ scheduledAt: iso(start), durationMinutes: 60, status }), later = now + DAY, state = (row: BookingRow) => bookingState(row, now);
  assert.equal(state({ status: "OPEN" }).step, "CHOOSE");
  assert.deepEqual(state({ status: "REQUESTED", startsAt: iso(later) }), { booked: null, step: "WAITING", time: later });
  assert.equal(state({ status: "REQUESTED", startsAt: iso(now - HOUR) }).step, "CHOOSE", "an old request is over");
  assert.equal(state({ status: "OFFERED", startsAt: iso(later) }).step, "OFFERED");
  assert.deepEqual(state({ status: "CONFIRMED", startsAt: iso(later), viewing: viewing("SCHEDULED", later + HOUR) }), { booked: { start: later + HOUR, end: later + 2 * HOUR }, step: "BOOKED", time: null }, "moved by the agent");
  assert.equal(state({ status: "CONFIRMED", viewing: viewing("CANCELLED", later) }).step, "CANCELLED", "cancelled by the agent");
  assert.equal(state({ status: "CONFIRMED", viewing: viewing("COMPLETED", now - DAY) }).step, "DONE");
  assert.equal(state({ status: "CONFIRMED", viewing: viewing("SCHEDULED", now - HOUR) }).step, "DONE");
  const change = state({ status: "REQUESTED", startsAt: iso(later), viewing: viewing("SCHEDULED", later + DAY) });
  assert.equal(change.step, "WAITING"); assert.equal(change.booked?.start, later + DAY, "the old time stays until the new one is confirmed");
  assert.equal(state({ status: "DECLINED", startsAt: iso(later), viewing: viewing("SCHEDULED", later) }).booked?.start, later);
});

test("the client reads general facts, never which home it is", () => {
  const property = { propertyType: "APARTMENT", bedrooms: 2, community: "Dubai Marina", area: "Marina Walk", emirate: "DUBAI", propertyReference: "MAR-1204", unitNumber: "1204", address: "Tower 5", project: { projectName: "Secret Tower" } };
  const shown = publicProperty(property);
  assert.deepEqual(shown, { title: "2-bedroom apartment", place: "Dubai Marina, Dubai" });
  assert.deepEqual(publicProperty({ propertyType: "APARTMENT", bedrooms: 0, community: "Dubai", emirate: "DUBAI" }), { title: "Studio apartment", place: "Dubai" });
  assert.deepEqual(publicProperty({ propertyType: "OFFICE" }), { title: "Office", place: "" });
});

test("prepared messages use the first name and Dubai time", () => {
  const time = Date.parse("2027-01-06T11:00:00Z");
  assert.equal(spokenTime(time), "Wednesday 6 January at 3:00 PM");
  assert.equal(inviteMessage({ client: "Sara Khan", property: "studio", link: "https://x.test/viewing/k" }), "Hello Sara, please choose a time to view the studio: https://x.test/viewing/k");
  assert.equal(confirmedMessage({ client: " ", property: "studio", time, agent: "Omar", link: null }), "Hello there, your viewing of the studio is confirmed for Wednesday 6 January at 3:00 PM (Dubai time) with Omar.");
});

test("a link works for its request, version and server key only", () => {
  const key = randomBytes(32), id = randomUUID(), link = bookingLinkKey(key, id, 3), read = readBookingLinkKey(link)!;
  assert.equal(read.id, id); assert.match(link, /^[A-Za-z0-9_-]{75}$/);
  assert.equal(bookingLinkValid(key, id, 3, read.signature), true);
  assert.equal(bookingLinkValid(key, id, 4, read.signature), false, "replaced");
  assert.equal(bookingLinkValid(key, randomUUID(), 3, read.signature), false);
  assert.equal(bookingLinkValid(randomBytes(32), id, 3, read.signature), false);
  for (const wrong of ["", "x", link.slice(1), `${link}A`, link.replace(/^./, "Z"), `${link.slice(0, -1)}/`]) assert.equal(readBookingLinkKey(wrong), null);
  assert.throws(() => bookingLinkKey(key, "not-an-id", 1));
});

test("inputs accept only what each step needs", () => {
  const startsAt = "2027-01-06T11:00:00.000Z", expectedUpdatedAt = startsAt;
  assert.deepEqual(clientActionSchema.parse({ action: "request", startsAt, note: "  " }), { action: "request", startsAt, note: null, reminders: false });
  for (const wrong of [{ action: "request" }, { action: "confirm" }, { action: "request", startsAt: "tomorrow" }, { action: "request", startsAt, note: "x".repeat(501) }, { action: "accept", startsAt, leadId: randomUUID() }]) assert.equal(clientActionSchema.safeParse(wrong).success, false);
  assert.equal(bookingAnswerSchema.safeParse({ action: "offer", expectedUpdatedAt }).success, false);
  assert.equal(bookingAnswerSchema.safeParse({ action: "confirm", expectedUpdatedAt, startsAt }).success, false, "an agent confirms the asked time, not another");
});

test("the lead's history says what the client did, not the agent", () => {
  const entry = (step: string, startsAt?: string) => ({ kind: "LEAD_VIEWING_REQUEST_CHANGED", actor: { displayName: "Omar" }, metadata: { step, startsAt } }) as never;
  assert.equal(leadActivityActor(entry("REQUESTED")), "The client, through the booking link");
  assert.equal(leadActivityActor(entry("OFFERED")), "Omar");
  assert.equal(leadActivityActor({ kind: "LEAD_PROPERTY_VIEWING_SCHEDULED", actor: { displayName: "Omar" }, metadata: { byClient: true } } as never), "The client, through the booking link");
  assert.equal(leadActivityDescription(entry("REQUESTED", "2027-01-06T11:00:00Z"), []), "Asked for a viewing for 6 Jan 2027, 3:00 PM (Dubai time).");
  assert.equal(leadActivityDescription(entry("UNKNOWN"), []), null);
});
