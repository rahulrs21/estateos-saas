import assert from "node:assert/strict";
import { test } from "node:test";
import { ADAPTERS, WEBHOOK_SLUGS, canSend } from "../src/modules/inbox/adapters";
import { gupshupAdapter } from "../src/modules/inbox/adapters/gupshup";
import { WebhookPayloadError, type WebhookRequest } from "../src/modules/inbox/adapters/types";
import { GUPSHUP_API_KEY, GUPSHUP_APP_ID, GUPSHUP_APP_NAME, gupshupAdvice, gupshupMediaUrlAllowed, gupshupTemplateParams, normalizeGupshupTemplate } from "../src/modules/inbox/gupshup";
import { isWhatsAppProvider } from "../src/modules/inbox/model";
import { deliveryTransition } from "../src/modules/inbox/policy";
import { whatsappFailureReason } from "../src/modules/inbox/whatsapp-errors";
import { selectable } from "../src/modules/inbox/whatsapp-templates";

// Test keys and fictional numbers only (+44 7700 900xxx). Nothing here contacts Gupshup.
const KEY = "A".repeat(20) + "b1_-" + "C".repeat(19);
const OTHER = "B".repeat(43);
const NOW = Date.parse("2026-12-28T10:00:00Z");
const AT = Date.parse("2026-12-28T09:59:00Z");
const APP_ID = "0a6f5e4d-1234-4c8b-9f21-7d3e5a9b1c40";

const request = (body: unknown, key = KEY): WebhookRequest => ({rawBody: typeof body === "string" ? body : JSON.stringify(body), contentType: "application/json", headers: {}, now: NOW,
  url: `https://crm.example.test/api/inbox/webhooks/gupshup/5f0c3f0a-0000-4000-8000-000000000001/${key}`});
const message = (type: string, payload: unknown, extra: Record<string, unknown> = {}) => request({app: "FictionalRealty", timestamp: AT, version: 2, type: "message",
  payload: {id: "ABEGtest1", source: "447700900123", type, payload, sender: {phone: "447700900123", name: "Layla Example", country_code: "44", dial_code: "7700900123"}, ...extra}});
const receipt = (payload: Record<string, unknown>) => request({app: "FictionalRealty", timestamp: AT, version: 2, type: "message-event", payload});

test("a Gupshup request is accepted only at the channel's own secret address", () => {
  assert.equal(gupshupAdapter.verifyWebhook(message("text", {text: "Hi"}), KEY), true);
  assert.equal(gupshupAdapter.verifyWebhook(message("text", {text: "Hi"}), OTHER), false, "another channel's key");
  for (const key of ["", KEY.slice(0, 42), `${KEY}x`, KEY.toLowerCase(), OTHER]) assert.equal(gupshupAdapter.verifyWebhook(request({}, key), KEY), false, `the key "${key.slice(0, 6)}…" is refused`);
  assert.equal(gupshupAdapter.verifyWebhook({...request({}), url: `https://crm.example.test/api/inbox/webhooks/gupshup/x?key=${KEY}`}, KEY), false, "the key counts only as the last part of the path");
  assert.equal(gupshupAdapter.verifyWebhook(request({}, ""), ""), false, "no stored key, no verification");
  assert.equal(gupshupAdapter.handshake(new URL("https://crm.example.test/?hub.mode=subscribe&hub.verify_token=a&hub.challenge=1"), "a"), null);
});

test("Gupshup messages become the same inbox events as Meta's", () => {
  const [text] = gupshupAdapter.parseWebhook(message("text", {text: "Is the Marina apartment available?"}));
  assert.deepEqual(text, {kind: "MESSAGE", accountId: "FictionalRealty", channel: "WHATSAPP", externalMessageId: "ABEGtest1", threadId: "wa:+447700900123", from: {phone: "+447700900123", name: "Layla Example"},
    to: null, subject: null, messageType: "TEXT", text: "Is the Marina apartment available?", timestamp: "2026-12-28T09:59:00.000Z", attachments: []});

  const url = `https://filemanager.gupshup.io/wa/${APP_ID}/wa/media/2f997fea-9696-46c4-a2e5-8667fd27988d?download=false`;
  const file = (type: string, payload: Record<string, unknown>) => { const event = gupshupAdapter.parseWebhook(message(type, payload))[0]; assert.equal(event.kind, "MESSAGE"); return event.kind === "MESSAGE" ? event : assert.fail(); };
  const image = file("image", {caption: "The view", url, contentType: "image/jpeg", urlExpiry: AT + 604_800_000});
  assert.deepEqual([image.messageType, image.text, image.attachments], ["IMAGE", "The view", [{providerMediaId: url, mimeType: "image/jpeg", fileName: null, sizeBytes: null}]]);
  const document = file("file", {name: "passport.pdf", url, contentType: "application/pdf"});
  assert.deepEqual([document.messageType, document.attachments[0].fileName], ["DOCUMENT", "passport.pdf"]);
  assert.equal(file("audio", {url, contentType: "audio/ogg; codecs=opus"}).attachments[0].mimeType, "audio/ogg");
  assert.equal(file("image", {url: `${url}${"x".repeat(200)}`, contentType: "image/png"}).attachments[0].providerMediaId, null, "an address too long to store is not cut into a wrong one");

  const place = file("location", {longitude: "55.1403", latitude: "25.0805", name: "Marina"});
  assert.deepEqual([place.messageType, place.text], ["LOCATION", "Location: Marina"]);
  assert.equal(file("contact", {contacts: [{name: {formatted_name: "Omar Example"}, phones: [{phone: "+44 7700 900456"}]}]}).text, "Contact: Omar Example (+447700900456)");
  assert.equal(file("button_reply", {title: "Yes, call me", id: "1"}).text, "Yes, call me");
  assert.equal(file("quick_reply", {text: "Stop", type: "button"}).text, "Stop", "a tapped button can opt the customer out like typed text");
  const unknown = file("order", {catalog: 1});
  assert.deepEqual([unknown.messageType, unknown.text], ["UNKNOWN", "[Unsupported WhatsApp message type: order]"], "unknown kinds are kept, never dropped silently");
});

test("receipts are matched by the ID Gupshup gave when the message was sent", () => {
  const status = (payload: Record<string, unknown>) => { const event = gupshupAdapter.parseWebhook(receipt(payload))[0]; return event?.kind === "STATUS" ? event : assert.fail(); };
  const sent = status({id: "gBEGwhatsapp", gsId: "ee4a68a0-1203-4c85-8dc3-49d0b3226a35", type: "delivered", destination: "447700900123", payload: {ts: Math.floor(AT / 1000)}});
  assert.deepEqual([sent.externalMessageId, sent.status, sent.timestamp], ["ee4a68a0-1203-4c85-8dc3-49d0b3226a35", "DELIVERED", "2026-12-28T09:59:00.000Z"]);
  const failed = status({id: "ee4a68a0-1203-4c85-8dc3-49d0b3226a35", type: "failed", destination: "447700900123", payload: {code: 1008, reason: "User is not Opted in and Inactive"}});
  assert.deepEqual([failed.externalMessageId, failed.status, failed.errorCode], ["ee4a68a0-1203-4c85-8dc3-49d0b3226a35", "FAILED", "1008"]);
  assert.match(whatsappFailureReason("failed:1008")!, /24 hours/);
  assert.match(whatsappFailureReason("failed:1003")!, /wallet.*\(Gupshup error 1003\)$/);
  assert.match(whatsappFailureReason("failed:131042")!, /\(WhatsApp error 131042\)$/, "a code Gupshup passes on from WhatsApp keeps its name");
  const queued = status({id: "ee4a68a0-1203-4c85-8dc3-49d0b3226a35", type: "enqueued", payload: {whatsappMessageId: "x"}});
  assert.deepEqual(deliveryTransition("QUEUED", queued.status), {apply: false, reason: "RAW_ONLY"}, "Gupshup taking a message is not WhatsApp sending it");
});

test("other Gupshup events are answered and ignored; broken, foreign or future ones are refused", () => {
  for (const type of ["platform-event", "user-event", "template-event", "account-event", "billing-event", "something-new"]) {
    assert.deepEqual(gupshupAdapter.parseWebhook(request({app: "FictionalRealty", appId: APP_ID, timestamp: AT, version: 2, type, payload: {type: "connectivity-check"}})), [], type);
  }
  assert.throws(() => gupshupAdapter.parseWebhook(request("not json")), WebhookPayloadError);
  assert.throws(() => gupshupAdapter.parseWebhook(request({object: "whatsapp_business_account", entry: []})), /version 2/, "Gupshup's Meta format is not read");
  assert.throws(() => gupshupAdapter.parseWebhook(request({type: "message", payload: {id: "1", source: "447700900123", type: "text"}})), /app name/);
  assert.throws(() => gupshupAdapter.parseWebhook(request({app: "FictionalRealty", type: "message", timestamp: NOW + 3_600_000, payload: {id: "1", source: "447700900123", type: "text", payload: {text: "x"}}})), /future/);
  assert.deepEqual(gupshupAdapter.parseWebhook(message("text", {text: "Hi"}, {id: null})), [], "a message without an ID could not be recorded once");
});

test("customers' files are fetched only from Gupshup's own file host", () => {
  assert.equal(gupshupMediaUrlAllowed("https://filemanager.gupshup.io/wa/a/wa/media/b?download=false"), true);
  for (const url of ["http://filemanager.gupshup.io/a", "https://filemanager.gupshup.io.evil.test/a", "https://gupshup.io/a", "https://x:y@filemanager.gupshup.io/a", "https://filemanager.gupshup.io:8443/a",
    "https://169.254.169.254/latest", "file:///etc/passwd", "", null, `https://filemanager.gupshup.io/${"a".repeat(200)}`]) assert.equal(gupshupMediaUrlAllowed(url), false, String(url));
  assert.equal(gupshupMediaUrlAllowed("http://127.0.0.1:4000/a"), false);
  assert.equal(gupshupMediaUrlAllowed("http://127.0.0.1:4000/a", "http://127.0.0.1:4000"), true, "the local test server only when named");
});

const template = (extra: Record<string, unknown> = {}, details: Record<string, unknown> = {}) => normalizeGupshupTemplate({id: "c6aecef6-bcb0-4fb1-8100-28c094e3bc6b", elementName: "viewing_reminder", languageCode: "en", status: "APPROVED",
  category: "UTILITY", templateType: "TEXT", data: "Hello {{1}}, your viewing is at {{2}}. | [Confirm]", containerMeta: JSON.stringify({data: "Hello {{1}}, your viewing is at {{2}}.", footer: "Fictional Realty", buttons: [{type: "QUICK_REPLY", text: "Confirm"}], ...details}), ...extra});

test("Gupshup templates: only text ones whose blanks have one clear order can be sent", () => {
  const ready = template()!;
  assert.equal(selectable(ready), true);
  assert.deepEqual([ready.id, ready.name, ready.body, ready.footer, ready.buttons], ["c6aecef6-bcb0-4fb1-8100-28c094e3bc6b", "viewing_reminder", "Hello {{1}}, your viewing is at {{2}}.", "Fictional Realty", [{type: "QUICK_REPLY", text: "Confirm"}]]);
  assert.deepEqual(gupshupTemplateParams(ready, {"BODY:2": " 4:30 PM ", "BODY:1": "Layla"}), ["Layla", "4:30 PM"]);

  const refused: Array<[string, ReturnType<typeof template>, RegExp]> = [
    ["an image header", template({templateType: "IMAGE"}), /image template/], ["a header with a blank", template({}, {header: "Hi {{1}}"}), /header has a blank/],
    ["blanks out of order", template({}, {data: "At {{2}} for {{1}}"}), /not numbered/], ["a blank used twice", template({}, {data: "{{1}} and {{1}}"}), /not numbered/],
    ["a link with a blank", template({}, {buttons: [{type: "URL", text: "Open", url: "https://example.test/{{1}}"}]}), /link button/], ["no text", template({data: ""}, {data: ""}), /no body text/],
  ];
  for (const [name, item, reason] of refused) { assert.equal(selectable(item!), false, name); assert.match(item!.unsupportedReason!, reason, name); }
  assert.equal(selectable(template({status: "PENDING"})!), false, "only approved ones");
  assert.equal(template({containerMeta: "{broken"})!.body, "Hello {{1}}, your viewing is at {{2}}. | [Confirm]", "unreadable details fall back to the listed text");
  assert.equal(template({id: ""}), null, "without Gupshup's ID it cannot be sent, so it is not offered");
});

test("what a company enters is checked, and refusals say what to do", () => {
  assert.ok(GUPSHUP_APP_NAME.test("FictionalRealty") && !GUPSHUP_APP_NAME.test("Fictional Realty") && !GUPSHUP_APP_NAME.test("a/b"));
  assert.ok(GUPSHUP_APP_ID.test(APP_ID) && !GUPSHUP_APP_ID.test(`${APP_ID}/../x`));
  assert.ok(GUPSHUP_API_KEY.test("sk_0123456789abcdef") && !GUPSHUP_API_KEY.test("short") && !GUPSHUP_API_KEY.test("two words 0123456789\nX: y"));
  assert.match(gupshupAdvice(401, "Authentication Failed"), /App API Key/);
  assert.match(gupshupAdvice(400, "Invalid app id provided"), /App ID/);
  assert.match(gupshupAdvice(400, "Insufficient balance"), /wallet/);
  assert.equal(gupshupAdvice(400, "Something else"), "");
});

test("Gupshup is a WhatsApp channel, and the shared simulator adapter never sends for it", () => {
  assert.equal(WEBHOOK_SLUGS.gupshup, "GUPSHUP");
  assert.equal(ADAPTERS.GUPSHUP, gupshupAdapter);
  assert.equal(canSend("GUPSHUP"), false);
  assert.deepEqual(["WHATSAPP_CLOUD", "GUPSHUP", "GMAIL", "DEVELOPMENT_SIMULATOR", null].map(provider => isWhatsAppProvider(provider as never)), [true, true, false, false, false]);
});
