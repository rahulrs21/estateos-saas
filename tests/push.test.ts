import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import vm from "node:vm";
import { callMessage, deliver, deviceId, deviceSchema, testMessage } from "../src/modules/push/model";

const CALL = "3f2b8c1a-0d4e-4f6a-9b7c-112233445566", ORG = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ringing = (extra = {}) => ({organizationId: ORG, callId: CALL, from: "Rahul", ringUntil: new Date(Date.now() + 60_000).toISOString(), ...extra});

test("a device is one stable row, and odd tokens are refused", () => {
  const token = "abcDEF123:APA91b-_".repeat(4);
  assert.equal(deviceId(token), deviceId(token));
  assert.notEqual(deviceId(token), deviceId(token + "x"));
  assert.match(deviceId(token), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(deviceSchema.safeParse({token}).success, true);
  for (const bad of ["short", "has spaces in the token value", "x".repeat(513)]) assert.equal(deviceSchema.safeParse({token: bad}).success, false);
  assert.equal(deviceSchema.safeParse({token, organizationId: ORG}).success, false, "the browser cannot name a company");
});

test("a call push is urgent, ends with the ring, and carries no title or client", () => {
  const now = Date.now(), message = callMessage(ringing({ringUntil: new Date(now + 42_000).toISOString()}), now);
  assert.deepEqual(message.webpush.headers, {TTL: "42", Urgency: "high"});
  assert.deepEqual(Object.keys(message.data).sort(), ["callId", "from", "kind", "organizationId", "ringUntil"]);
  assert.equal(callMessage(ringing({ringUntil: new Date(now - 5000).toISOString()}), now).webpush.headers.TTL, "1");
  assert.ok(Object.values(testMessage().data).every(value => typeof value === "string"));
});

test("devices that are gone are forgotten; a passing problem keeps them", async () => {
  const removed: string[][] = [], devices = [{id: "a", token: "ta"}, {id: "b", token: "tb"}, {id: "c", token: "tc"}];
  const answers = [null, "messaging/registration-token-not-registered", "messaging/internal-error"];
  const result = await deliver(devices, testMessage(), {send: async () => answers, remove: async ids => { removed.push(ids); }});
  assert.equal(result.sent, 1);
  assert.deepEqual(removed, [["b"]]);
  await deliver([], testMessage(), {send: async () => { throw new Error("nothing to send"); }, remove: async () => undefined});
});

/** public/push-sw.js with a fake browser around it. Waits pass at once, on a clock the test controls. */
function worker({pages = [] as Array<{url: string; answer?: object}>, stillRinging = () => true as boolean | number, vibrates = true} = {}) {
  const handlers: Record<string, (event: object) => void> = {}, shown: Array<Record<string, unknown>> = [], requests: Array<{path: string; init?: {method?: string; headers?: Record<string, string>}}> = [];
  let current: Array<{title: string; data: Record<string, unknown>; close: () => void}> = [], clock = 1_000_000;
  const opened: string[] = [], posted: object[] = [];
  class FakeDate extends Date { static now() { return clock; } }
  class Channel { port1 = {onmessage: null as null | ((event: object) => void)}; port2 = {postMessage: (data: object) => this.port1.onmessage?.({data})}; }
  const clients = pages.map(page => ({url: `https://app.test${page.url}`, focused: false, focus: async function () { return this; }, postMessage: (message: object, ports?: Array<{postMessage: (data: object) => void}>) => { posted.push(message); if (page.answer && ports) ports[0].postMessage(page.answer); }}));
  const self = {
    addEventListener: (name: string, handler: (event: object) => void) => { handlers[name] = handler; }, skipWaiting: () => undefined,
    clients: {claim: async () => undefined, matchAll: async () => clients, openWindow: async (path: string) => { opened.push(path); }},
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => { shown.push({title, ...options}); const item = {title, data: options.data as Record<string, unknown>, close: () => { current = current.filter(entry => entry !== item); }}; current = [item]; },
      getNotifications: async () => [...current],
    },
  };
  class Notification {}
  if (vibrates) Object.defineProperty(Notification.prototype, "vibrate", {value: []});
  vm.runInNewContext(readFileSync(join(process.cwd(), "public/push-sw.js"), "utf8"), {
    self, URL, MessageChannel: Channel, Notification, Date: FakeDate, setTimeout: (done: () => void, milliseconds: number) => setImmediate(() => { clock += milliseconds; done(); }),
    fetch: async (path: string, init?: object) => {
      requests.push({path, init});
      if (path === "/api/auth/csrf") return {ok: true, json: async () => ({csrfToken: "csrf-1"})};
      const answer = stillRinging();
      return typeof answer === "number" ? {ok: false, status: answer} : {ok: true, json: async () => ({data: answer ? [{id: CALL}] : []})};
    },
  });
  const fire = async (name: string, event: object) => { let work: Promise<unknown> = Promise.resolve(); handlers[name]({...event, waitUntil: (promise: Promise<unknown>) => { work = promise; }}); await work; };
  const push = (data: object) => fire("push", {data: {json: () => ({data})}});
  const call = (extra = {}) => push({kind: "call", callId: CALL, organizationId: ORG, from: "Rahul", ringUntil: new Date(clock + 60_000).toISOString(), ...extra});
  return {push, call, shown, requests, opened, posted, showing: () => current.map(item => item.title), dismiss: () => { current = []; },
    click: (action = "") => fire("notificationclick", {action, notification: {data: {callId: CALL, organizationId: ORG}, close: () => undefined}})};
}

test("with EstateOS closed the device is alerted again and again, then told it missed the call", async () => {
  const phone = worker();
  await phone.call();
  const rings = phone.shown.filter(item => item.title === "Rahul is calling");
  assert.ok(rings.length >= 10, `${rings.length} alerts in a minute`);
  assert.ok(rings.every(item => item.renotify === true && !item.silent && item.tag === "estateos-call"));
  assert.deepEqual(phone.showing(), ["Missed video call"]);
  assert.equal(phone.shown.at(-1)!.silent, true);
});

test("the alert stops when the caller hangs up or it was answered elsewhere, and when it is swiped away", async () => {
  let checks = 0;
  const ended = worker({stillRinging: () => ++checks < 3});
  await ended.call();
  assert.deepEqual(ended.showing(), []);
  assert.equal(ended.shown.length, 3);
  const swiped = worker({stillRinging: () => { swiped.dismiss(); return true; }});
  await swiped.call();
  assert.ok(swiped.shown.length <= 2 && !swiped.showing().includes("Missed video call"));
});

test("a signed-out or offline phone still alerts for the whole ring", async () => {
  const phone = worker({stillRinging: () => 401});
  await phone.call();
  assert.ok(phone.shown.length >= 10);
});

test("an open EstateOS rings itself: no second alert in front, a silent one from a background tab", async () => {
  const front = worker({pages: [{url: "/leads", answer: {visible: true, sound: true}}]});
  await front.call();
  assert.equal(front.shown.length, 0);
  const safari = worker({pages: [{url: "/leads", answer: {visible: true, sound: true}}], vibrates: false});
  await safari.call();
  assert.equal(safari.shown.length, 1, "Safari must show something for every push");
  assert.deepEqual(safari.showing(), []);
  const behind = worker({pages: [{url: "/leads", answer: {visible: false, sound: true}}]});
  await behind.call();
  assert.ok(behind.shown.every(item => item.silent === true));
  const frozen = worker({pages: [{url: "/leads"}, {url: "/call/abc", answer: {visible: true, sound: true}}]});
  await frozen.call();
  assert.ok(frozen.shown.length >= 10, "a frozen page and a client's call page do not count");
});

test("tapping opens the call, in the open window if there is one; declining tells the server", async () => {
  const closed = worker();
  await closed.click();
  assert.deepEqual(closed.opened, [`/video/${CALL}`]);
  const open = worker({pages: [{url: "/leads"}]});
  await open.click("answer");
  assert.deepEqual(open.opened, []);
  assert.deepEqual(JSON.parse(JSON.stringify(open.posted)), [{type: "estateos-open", path: `/video/${CALL}`}]);
  const declined = worker();
  await declined.click("decline");
  const request = declined.requests.at(-1)!;
  assert.equal(request.path, `/api/video/calls/${CALL}/decline`);
  assert.equal(request.init?.headers?.["X-CSRF-Token"], "csrf-1");
  assert.equal(request.init?.headers?.["X-EstateOS-Organization"], ORG);
  assert.deepEqual(declined.opened, []);
});

test("a malformed push never shows a call or opens another address", async () => {
  const phone = worker();
  await phone.call({callId: "../../evil"});
  assert.equal(phone.shown.length, 0);
  await phone.push({kind: "test"});
  assert.equal(phone.shown[0].body, "Call alerts work on this device.");
});
