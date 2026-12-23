import assert from "node:assert/strict";
import test from "node:test";
import {
  afterEmpty, callIdFromRoom, callMinutes, createCallSchema, guestIdentity, guestNameSchema, inviteText, memberIdentity, moderateSchema, parseIdentity, roomName, updateCallSchema, waitingGuests,
} from "../src/modules/video-calls/model";
import { videoConfig } from "../src/modules/video-calls/server/config";
import { guestLinkKey, guestLinkValid, guestToken, guestTokenValid, readGuestLinkKey } from "../src/modules/video-calls/server/guest-link";
import { cleanVolume } from "../src/modules/video-calls/components/sound";
import { ringSamples } from "../src/modules/video-calls/components/ringtone";

const CALL = "3f2b8c1a-0d4e-4f6a-9b7c-112233445566", OTHER = "3f2b8c1a-0d4e-4f6a-9b7c-112233445567", REQUEST = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const SECRET = "unit-test-secret-that-is-long-enough-000", minutes = (value: number) => new Date(Date.now() + value * 60_000).toISOString();

test("a client link opens one call at one version, and nothing else", () => {
  const key = guestLinkKey(SECRET, CALL, 1), read = readGuestLinkKey(key);
  assert.equal(key.length, 75);
  assert.equal(read?.callId, CALL);
  assert.equal(guestLinkValid(SECRET, CALL, 1, read!.signature), true);
  assert.equal(guestLinkValid(SECRET, CALL, 2, read!.signature), false, "a replaced link stops working");
  assert.equal(guestLinkValid(SECRET, OTHER, 1, read!.signature), false, "the signature belongs to one call");
  assert.equal(guestLinkValid("another-secret-that-is-long-enough-00000", CALL, 1, read!.signature), false);
  for (const bad of ["", CALL, key.slice(0, -1), `${key}A`, key.replace(/^./, "G"), `../${key}`]) assert.equal(readGuestLinkKey(bad), null, bad);
  assert.throws(() => guestLinkKey(SECRET, "not-an-id", 1));
});

test("a guest token proves one guest in one call and is not a link", () => {
  const token = guestToken(SECRET, CALL, REQUEST);
  assert.equal(guestTokenValid(SECRET, CALL, REQUEST, token), true);
  assert.equal(guestTokenValid(SECRET, CALL, OTHER, token), false);
  assert.equal(guestTokenValid(SECRET, OTHER, REQUEST, token), false);
  assert.equal(guestTokenValid(SECRET, CALL, REQUEST, ""), false);
  assert.equal(guestLinkValid(SECRET, CALL, 1, token), false);
});

test("the video server is used only when it is completely and safely configured", () => {
  const good = {LIVEKIT_URL: "wss://estate.livekit.cloud/", LIVEKIT_API_KEY: "key", LIVEKIT_API_SECRET: SECRET, NODE_ENV: "production"};
  assert.deepEqual(videoConfig(good).config, {url: "wss://estate.livekit.cloud", apiUrl: "https://estate.livekit.cloud", apiKey: "key", apiSecret: SECRET});
  assert.match(videoConfig({}).problem!, /LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET are not set/);
  assert.equal(videoConfig({...good, LIVEKIT_URL: "ws://127.0.0.1:7880"}).config, null, "no unencrypted video in production");
  assert.ok(videoConfig({...good, LIVEKIT_URL: "ws://127.0.0.1:7880", NODE_ENV: "development"}).config);
  for (const url of ["ws://example.com", "https://example.com", "wss://user@example.com", "wss://example.com/path", "ws://localhost.example.com"]) assert.equal(videoConfig({...good, LIVEKIT_URL: url, NODE_ENV: "development"}).config, null, url);
  const short = videoConfig({...good, LIVEKIT_API_SECRET: "too-short-value"});
  assert.equal(short.config, null);
  assert.doesNotMatch(short.problem!, /too-short-value/, "a problem never contains the value");
});

test("ids from lists and search, which have no dashes, are accepted everywhere a call takes an id", () => {
  const plain = CALL.replaceAll("-", ""), base = {requestId: CALL, kind: "CLIENT", title: "Viewing"};
  assert.equal(createCallSchema.parse({...base, leadId: plain}).leadId, CALL);
  assert.equal(createCallSchema.parse({...base, contactId: plain.toUpperCase()}).contactId, CALL);
  assert.deepEqual(createCallSchema.parse({...base, inviteeIds: [plain]}).inviteeIds, [CALL]);
  for (const leadId of ["", plain.slice(1), `${plain}0`, "x".repeat(32)]) assert.equal(createCallSchema.safeParse({...base, leadId}).success, false, leadId);
});

test("room names and identities round-trip and refuse anything else", () => {
  assert.equal(callIdFromRoom(roomName(CALL)), CALL);
  for (const name of ["", CALL, "estateos-", "estateos-x", `other-${CALL}`, `estateos-${CALL}x`]) assert.equal(callIdFromRoom(name), null, name);
  assert.deepEqual(parseIdentity(memberIdentity(CALL)), {type: "member", id: CALL});
  assert.deepEqual(parseIdentity(guestIdentity(CALL)), {type: "guest", id: CALL});
  for (const identity of ["", CALL, `host:${CALL}`, `member:${CALL} `, "guest:1"]) assert.equal(parseIdentity(identity), null, identity);
  assert.equal(moderateSchema.safeParse({identity: memberIdentity(CALL), action: "PROMOTE"}).success, false);
});

test("a planned call left early waits for its time; every other empty call ends", () => {
  const startsAt = "2026-12-22T10:00:00Z", at = (time: string) => Date.parse(`2026-12-22T${time}Z`);
  assert.equal(afterEmpty({scheduled: true, startsAt, durationMinutes: 30}, at("09:40:00")), "REOPEN");
  assert.equal(afterEmpty({scheduled: true, startsAt, durationMinutes: 30}, at("10:29:00")), "REOPEN");
  assert.equal(afterEmpty({scheduled: true, startsAt, durationMinutes: 30}, at("10:30:00")), "END");
  assert.equal(afterEmpty({scheduled: false, startsAt, durationMinutes: 30}, at("10:01:00")), "END");
});

test("call length is never negative and is 0 for a call that never started", () => {
  assert.equal(callMinutes("2026-12-22T10:00:00Z", "2026-12-22T10:31:20Z"), 31);
  assert.equal(callMinutes(null, "2026-12-22T10:31:20Z"), 0);
  assert.equal(callMinutes("2026-12-22T10:00:00Z", null), 0);
  assert.equal(callMinutes("2026-12-22T10:00:00Z", "2026-12-22T09:00:00Z"), 0);
});

test("only guests whose page is still open are at the door", () => {
  const now = Date.parse("2026-12-22T10:00:00Z"), seen = (seconds: number) => new Date(now - seconds * 1000).toISOString();
  const guests = [{id: 1, status: "WAITING", lastSeenAt: seen(5)}, {id: 2, status: "WAITING", lastSeenAt: seen(31)}, {id: 3, status: "ADMITTED", lastSeenAt: seen(1)}, {id: 4, status: "DENIED", lastSeenAt: seen(1)}];
  assert.deepEqual(waitingGuests(guests, now).map(guest => guest.id), [1]);
});

test("a guest's name is one clean line", () => {
  assert.equal(guestNameSchema.parse("  Layla\n  Haddad "), "Layla Haddad");
  assert.equal(guestNameSchema.parse("ليلى حداد"), "ليلى حداد");
  assert.equal(guestNameSchema.parse("Host\u202Eabc"), "Host abc", "text-direction tricks are removed");
  for (const bad of ["", " ", "A", "\u200b\u200b\u200b", "x".repeat(61)]) assert.equal(guestNameSchema.safeParse(bad).success, false, JSON.stringify(bad));
});

test("calls accept one client at most, a future time, and nothing about roles or companies", () => {
  const base = {requestId: REQUEST, kind: "CLIENT", title: " Villa tour "};
  const ok = createCallSchema.parse({...base, leadId: CALL});
  assert.deepEqual({title: ok.title, invitees: ok.inviteeIds, room: ok.waitingRoom, length: ok.durationMinutes}, {title: "Villa tour", invitees: [], room: true, length: 30});
  const refused: Array<[string, object]> = [
    ["a lead and a contact", {...base, leadId: CALL, contactId: OTHER}], ["a team call about a lead", {...base, kind: "TEAM", leadId: CALL}], ["the past", {...base, startsAt: minutes(-30)}],
    ["more than a year away", {...base, startsAt: minutes(366 * 24 * 60)}], ["no title", {...base, title: "  "}], ["a company from the browser", {...base, organizationId: CALL}],
    ["a chosen host", {...base, hostMembershipId: CALL}], ["too many colleagues", {...base, inviteeIds: Array.from({length: 21}, () => CALL)}], ["an endless call", {...base, durationMinutes: 481}],
  ];
  for (const [why, input] of refused) assert.equal(createCallSchema.safeParse(input).success, false, why);
  assert.equal(createCallSchema.safeParse({...base, startsAt: minutes(60)}).success, true);
  assert.equal(updateCallSchema.safeParse({title: "A", startsAt: minutes(60), durationMinutes: 30, waitingRoom: true}).success, false, "an edit names the version it changes");
});

test("the invitation has the company, title, time and link", () => {
  const text = inviteText({company: "Marina Homes", title: "Villa tour", when: "22 Dec 2026, 2:00 PM", link: "https://crm.example/call/abc"});
  assert.equal(text, "Marina Homes invites you to a video call: Villa tour\n22 Dec 2026, 2:00 PM (Dubai time)\nJoin from your browser, no app or account needed:\nhttps://crm.example/call/abc");
});

test("a saved call volume is always a usable percentage", () => {
  for (const [value, expected] of [[0, 0], [100, 100], [200, 200], [250, 200], [-5, 0], [99.6, 100], [NaN, 100], [Infinity, 100], ["50", 100], [null, 100]] as const) assert.equal(cleanVolume(value), expected, String(value));
});

test("the ringtone is loud, does not distort, and loops without a click", () => {
  for (const rate of [44_100, 48_000]) {
    const samples = ringSamples(rate), peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    assert.equal(samples.length, rate * 3);
    assert.ok(peak > 0.8 && peak < 0.9, `peak ${peak}`);
    assert.equal(samples[0], 0);
    assert.ok(samples.slice(-rate / 4).every(value => value === 0), "it ends in silence");
  }
});
