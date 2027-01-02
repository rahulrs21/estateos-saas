import assert from "node:assert/strict";
import { test } from "node:test";
import { mobileNotificationsSchema, phoneNotificationType, PUSH_TITLES, pushDataSchema, pushMessage } from "../src/modules/mobile/notifications";
import { deliverPush, deviceId, type PendingNotification, type PushPorts } from "../src/modules/mobile/push-delivery";

const orgA = "11111111-1111-4111-8111-111111111111";
const orgB = "22222222-2222-4222-8222-222222222222";
const note = (overrides: Partial<PendingNotification>): PendingNotification => ({
  id: "n1", organizationId: orgA, audience: "MEMBER", recipientMembershipId: "m1", type: "LEAD_ASSIGNED", leadId: "l1", ...overrides,
});

function ports(devices: Record<string, { id: string; token: string }[]>, unregistered: string[] = []) {
  const calls: string[] = [];
  const sent: { tokens: string[]; title: string; data: Record<string, string> }[] = [];
  const impl: PushPorts = {
    devicesFor: async notification => devices[notification.audience === "ADMIN" ? `${notification.organizationId}:admins` : notification.recipientMembershipId ?? ""] ?? [],
    markPushed: async (organizationId, ids) => { calls.push(`mark ${organizationId} ${ids.join(",")}`); },
    send: async (tokens, message) => {
      calls.push(`send ${tokens.join(",")}`);
      sent.push({ tokens, title: message.title, data: message.data });
      return { sent: tokens.length - tokens.filter(token => unregistered.includes(token)).length, unregistered: tokens.filter(token => unregistered.includes(token)) };
    },
    removeDevices: async (organizationId, ids) => { calls.push(`remove ${organizationId} ${ids.join(",")}`); },
  };
  return { impl, calls, sent };
}

test("a push carries a fixed title and IDs only, never names or message text", () => {
  const message = pushMessage({ id: "n1", organizationId: orgA, type: "LEAD_ASSIGNED", leadId: "l1" });
  assert.equal(message.title, PUSH_TITLES.LEAD_ASSIGNED);
  assert.deepEqual(pushDataSchema.parse(message.data), { notificationId: "n1", organizationId: orgA, type: "LEAD_ASSIGNED", leadId: "l1" });
  assert.ok(Object.values(message.data).every(value => typeof value === "string"), "FCM data values are strings");
  assert.ok(!("leadId" in pushMessage({ id: "n2", organizationId: orgA, type: "AUTOMATION" }).data));
});

test("notifications are marked as handed over before sending, per company, and reach the right phones", async () => {
  const { impl, calls, sent } = ports({
    m1: [{ id: "d1", token: "token-member-phone" }],
    [`${orgB}:admins`]: [{ id: "d2", token: "token-owner-phone" }, { id: "d3", token: "token-admin-phone" }],
  });
  const summary = await deliverPush([
    note({}),
    note({ id: "n2", organizationId: orgB, audience: "ADMIN", recipientMembershipId: null, type: "APPROVAL_REQUESTED", leadId: null }),
    note({ id: "n3", recipientMembershipId: "m-without-phone" }),
    note({ id: "n4", recipientMembershipId: null }),
  ], impl);
  assert.deepEqual(calls, [`mark ${orgA} n1,n3,n4`, "send token-member-phone", `mark ${orgB} n2`, "send token-owner-phone,token-admin-phone"]);
  assert.equal(sent[1]?.title, PUSH_TITLES.APPROVAL_REQUESTED);
  assert.deepEqual(summary, { notifications: 4, sent: 3, removedDevices: 0 });
});

test("phones FCM no longer knows are removed, and skipped for the rest of the round", async () => {
  const { impl, calls } = ports({ m1: [{ id: "d1", token: "token-gone" }, { id: "d2", token: "token-ok" }] }, ["token-gone"]);
  const summary = await deliverPush([note({}), note({ id: "n2" })], impl);
  assert.deepEqual(calls, [`mark ${orgA} n1,n2`, "send token-gone,token-ok", "send token-ok", `remove ${orgA} d1`]);
  assert.deepEqual(summary, { notifications: 2, sent: 2, removedDevices: 1 });
});

test("a phone is one row: the same token always gives the same device id, a UUID", () => {
  const id = deviceId("fcm-token-abc:APA91b");
  assert.equal(id, deviceId("fcm-token-abc:APA91b"));
  assert.notEqual(id, deviceId("another-token"));
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("the phone's notification list matches the web bell's response", () => {
  const view = { notifications: [{ id: "n1", type: "INBOX_ASSIGNED", title: "Conversation assigned", body: "Omar", readAt: null, createdAt: "2026-12-11T06:00:00.000Z", lead: { id: "l1", fullName: "Omar", leadNumber: null } }], total: 1, unread: 1 };
  const parsed = mobileNotificationsSchema.parse(view);
  assert.equal(parsed.notifications[0]?.lead?.fullName, "Omar");
  assert.equal(parsed.unread, 1);
});

test("a deal reaches a phone as a general kind, because installed apps refuse a kind they do not know", () => {
  assert.equal(phoneNotificationType("DEAL"), "AUTOMATION");
  assert.equal(phoneNotificationType("VIEWING"), "AUTOMATION");
  assert.equal(phoneNotificationType("VIDEO_CALL"), "VIDEO_CALL");
  const message = pushMessage({ id: "n1", organizationId: orgA, type: "DEAL" });
  assert.equal(message.title, "A deal needs your attention");
  assert.equal(pushDataSchema.parse(message.data).type, "AUTOMATION");
});
