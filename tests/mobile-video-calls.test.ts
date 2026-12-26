import assert from "node:assert/strict";
import { test } from "node:test";
import { callPushMessage, callPushSchema, mobileNotificationsSchema, PUSH_TITLES, pushDataSchema, pushMessage } from "../src/modules/mobile/notifications";
import { ringPhones } from "../src/modules/mobile/push-delivery";
import { videoCallCreateRequest, videoCallTitle, videoCallUpdateRequest, videoClient, type VideoCallDraft } from "../src/modules/mobile/video-calls";
import { createCallSchema, updateCallSchema } from "../src/modules/video-calls/model";
import { MAX_CHAT, readRoomMessage, roleFrom, ROOM_CHAT, ROOM_HAND, roomMessage } from "../src/modules/video-calls/room-messages";

const ORG = "11111111-1111-4111-8111-111111111111", CALL = "3f2b8c1a-0d4e-4f6a-9b7c-112233445566", REQUEST = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const LEAD = "33333333-3333-4333-8333-333333333333", COLLEAGUE = "44444444-4444-4444-8444-444444444444";
const draft = (overrides: Partial<VideoCallDraft> = {}): VideoCallDraft => ({ kind: "TEAM", startsAt: null, title: "", client: null, inviteeIds: [], durationMinutes: 30, agenda: "", waitingRoom: true, ...overrides });

test("the phone's requests are ones the server accepts", () => {
  const now = videoCallCreateRequest(REQUEST, draft({ inviteeIds: [COLLEAGUE] }));
  assert.equal(now.startsAt, null);
  assert.equal(now.title, "Team call");
  assert.equal(createCallSchema.safeParse(now).success, true);
  const client = videoCallCreateRequest(REQUEST, draft({ kind: "CLIENT", client: { kind: "LEAD", id: LEAD, name: "Huda" }, startsAt: new Date(Date.now() + 3_600_000).toISOString(), agenda: "  Budget " }));
  assert.deepEqual([client.title, client.leadId, client.contactId, client.agenda], ["Call with Huda", LEAD, null, "Budget"]);
  assert.equal(createCallSchema.safeParse(client).success, true);
  const update = videoCallUpdateRequest(4, { ...draft({ title: " Handover " }), startsAt: new Date(Date.now() + 3_600_000).toISOString() });
  assert.deepEqual([update.expectedRevision, update.title], [4, "Handover"]);
  assert.equal(updateCallSchema.safeParse(update).success, true);
});

test("a team call never sends a client chosen before switching to Team", () => {
  const request = videoCallCreateRequest(REQUEST, draft({ client: { kind: "CONTACT", id: LEAD, name: "Huda" } }));
  assert.deepEqual([request.leadId, request.contactId, request.title], [null, null, "Team call"]);
  assert.equal(videoCallTitle({ kind: "CLIENT", client: null }), "Client call");
});

test("only the web's lead and contact addresses open a record", () => {
  assert.deepEqual(videoClient(`/leads/${LEAD}`), { kind: "LEAD", id: LEAD });
  assert.deepEqual(videoClient(`/contacts/${LEAD}`), { kind: "CONTACT", id: LEAD });
  for (const href of ["", "/leads/", `/video/${LEAD}`, `https://example.com/leads/${LEAD}`, `/leads/${LEAD}/edit`]) assert.equal(videoClient(href), null, href);
});

test("a video call invitation can be shown and pushed like every other notification", () => {
  assert.equal(pushMessage({ id: "n1", organizationId: ORG, type: "VIDEO_CALL" }).title, PUSH_TITLES.VIDEO_CALL);
  const list = mobileNotificationsSchema.safeParse({ total: 1, unread: 1, notifications: [{ id: "n1", type: "VIDEO_CALL", title: "Omar is calling you", body: "Handover", readAt: null, createdAt: "2026-12-25T08:00:00.000Z", lead: null }] });
  assert.equal(list.success, true);
});

test("a ringing push says no names, lasts as long as the ring, and is not read as a notification", () => {
  const now = Date.now(), message = callPushMessage({ organizationId: ORG, callId: CALL, ringUntil: new Date(now + 42_000).toISOString() }, now);
  assert.equal(message.seconds, 42);
  assert.equal(callPushSchema.safeParse(message.data).success, true);
  assert.equal(pushDataSchema.safeParse(message.data).success, false);
  assert.deepEqual(Object.keys(message.data).sort(), ["callId", "kind", "organizationId", "ringUntil"]);
  assert.equal(callPushMessage({ organizationId: ORG, callId: CALL, ringUntil: new Date(now - 5000).toISOString() }, now).seconds, 1);
});

test("ringing marks the invitations as handed over first, then rings every phone and forgets dead ones", async () => {
  const calls: string[] = [];
  const phones: Record<string, { id: string; token: string }[]> = { m1: [{ id: "d1", token: "t1" }, { id: "d2", token: "t2" }], m2: [] };
  const ports = {
    markPushed: async (ids: string[]) => { calls.push(`mark ${ids.join(",")}`); },
    devicesFor: async (id: string) => phones[id] ?? [],
    send: async (tokens: string[]) => { calls.push(`send ${tokens.join(",")}`); return { sent: 1, unregistered: ["t2"] }; },
    removeDevices: async (ids: string[]) => { calls.push(`remove ${ids.join(",")}`); },
  };
  const result = await ringPhones([{ membershipId: "m1", notificationId: "n1" }, { membershipId: "m2", notificationId: "n2" }], ports);
  assert.deepEqual(calls, ["mark n1,n2", "send t1,t2", "remove d2"]);
  assert.deepEqual(result, { sent: 1, removedDevices: 1 });
  calls.length = 0;
  assert.deepEqual(await ringPhones([], ports), { sent: 0, removedDevices: 0 });
  assert.deepEqual(calls, []);
});

test("messages in a room are read the same everywhere, and anything odd is ignored", () => {
  assert.deepEqual(readRoomMessage(ROOM_CHAT, roomMessage({ id: "1", text: "Hello" })), { type: "chat", id: "1", text: "Hello" });
  assert.deepEqual(readRoomMessage(ROOM_HAND, roomMessage({ up: true })), { type: "hand", up: true });
  const bytes = (text: string) => new TextEncoder().encode(text);
  const long = readRoomMessage(ROOM_CHAT, roomMessage({ id: "2", text: "x".repeat(MAX_CHAT + 50) }));
  assert.equal(long?.type === "chat" && long.text.length, MAX_CHAT);
  for (const [topic, payload] of [[ROOM_CHAT, bytes("not json")], [ROOM_CHAT, bytes("null")], [ROOM_CHAT, bytes('{"text":5}')], [ROOM_CHAT, bytes('{"id":"1","text":"  "}')], ["other", roomMessage({ id: "1", text: "Hi" })], [ROOM_CHAT, bytes("x".repeat(9000))]] as const) assert.equal(readRoomMessage(topic, payload), null);
});

test("only the signed token makes someone host or colleague", () => {
  assert.equal(roleFrom('{"role":"HOST"}'), "HOST");
  assert.equal(roleFrom('{"role":"MEMBER"}'), "MEMBER");
  for (const metadata of [undefined, "", "null", "[]", '{"role":"OWNER"}', "nonsense"]) assert.equal(roleFrom(metadata), "GUEST");
});
