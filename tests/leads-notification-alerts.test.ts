import assert from "node:assert/strict";
import { test } from "node:test";
import { alertPlan, badgeLabel, freshNotifications, MAX_SEPARATE_ALERTS, RINGING_CALL_TITLE } from "../src/modules/leads/distribution/notification-alerts";

const item = (id: string, read = false) => ({id, readAt: read ? "2026-12-07T08:00:00Z" : null});

test("the first check after opening the page never pops up old notifications", () => {
  assert.deepEqual(freshNotifications(null, [item("a"), item("b")]), []);
});

test("later checks pop up only unread notifications that were not there before", () => {
  const previous = new Set(["a", "b"]);
  assert.deepEqual(freshNotifications(previous, [item("c"), item("a"), item("d", true), item("b")]).map(row => row.id), ["c"]);
  assert.deepEqual(freshNotifications(previous, [item("a"), item("b")]), [], "nothing new, nothing shown");
});

test("a ringing call has its own card and does not pop up twice; an invitation still pops up", () => {
  const call = {...item("a"), type: "VIDEO_CALL", title: RINGING_CALL_TITLE}, invitation = {...item("b"), type: "VIDEO_CALL", title: "Invited to a video call"}, other = {...item("c"), type: "LEAD_ASSIGNED", title: RINGING_CALL_TITLE};
  assert.deepEqual(freshNotifications(new Set<string>(), [call, invitation, other]).map(row => row.id), ["b", "c"]);
});

test("several new notifications at once become one summary", () => {
  const few = [item("a"), item("b")];
  assert.deepEqual(alertPlan(few), {separate: few, summary: null});
  const many = Array.from({length: MAX_SEPARATE_ALERTS + 2}, (_, index) => item(String(index)));
  assert.deepEqual(alertPlan(many), {separate: [], summary: many.length});
});

test("the badge shows the unread count, capped at 99+", () => {
  assert.equal(badgeLabel(0), null);
  assert.equal(badgeLabel(3), "3");
  assert.equal(badgeLabel(99), "99");
  assert.equal(badgeLabel(150), "99+");
});
