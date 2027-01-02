import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import type { RequestOptions } from "node:https";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, it } from "node:test";
import { checkWebhookUrl, isPublicAddress } from "../src/modules/integrations/address";
import { generateApiKey, generateSigningSecret, keyRefusal, missingScopes, presentedKeyHash, sha256, vaultBinding, verifyWebhookSignature, webhookSignature } from "../src/modules/integrations/keys";
import {
  API_SCOPES, classifyResponse, deliveryErrorLabel, eventRecordKind, eventScope, integrationApps, isZapierUrl, MAX_ATTEMPTS, nextAttemptAt, shareOut, switchOffReason, WEBHOOK_EVENT_LABELS, WEBHOOK_EVENTS, type OverviewRows,
} from "../src/modules/integrations/model";
import { contactRecord, dealRecord, decodeCursor, encodeCursor, leadRecord, listingRecord, pageOf, viewingRecord, webhookMessage } from "../src/modules/integrations/present";
import { resolvePublic, sendWebhook, type Requester } from "../src/modules/integrations/send";
import { apiWebhookSchema, createApiLeadSchema, createKeySchema, createWebhookSchema, firstProblem, idempotencyKeySchema, listDealsSchema, listLeadsSchema } from "../src/modules/integrations/validation";
import { openSecret, sealSecret } from "../src/modules/inbox/vault";
import { LEAD_CHANNEL_LABELS, LEAD_CHANNELS } from "../src/modules/lead-capture/attribution";
import { leadActivityActor, leadActivityDescription, leadActivityLabel } from "../src/modules/leads/activity";
import { leadSourceName, sourceAfterEdit } from "../src/modules/leads/source-name";

const ORIGIN = "https://app.example.com";
const NOW = Date.parse("2026-12-26T08:00:00Z");

describe("API keys", () => {
  it("a key is random, recognisable, and stored only as its hash", () => {
    const first = generateApiKey(), second = generateApiKey();
    assert.match(first.key, /^eos_[A-Za-z0-9_-]{43}$/);
    assert.notEqual(first.key, second.key);
    assert.equal(first.prefix, first.key.slice(0, 12));
    assert.equal(first.keyHash, sha256(first.key));
    assert.equal(presentedKeyHash(`Bearer ${first.key}`), first.keyHash);
    assert.equal(presentedKeyHash(`bearer ${first.key}`), first.keyHash);
  });
  it("anything that is not a well-formed key is refused before the database is asked", () => {
    const { key } = generateApiKey();
    for (const header of [null, "", key, `Basic ${key}`, "Bearer", "Bearer eyJhbGciOi.firebase.token", `Bearer ${key}x`, `Bearer ${key.slice(0, -1)}`, `Bearer ${key} extra`, `Bearer ${key.replace("eos_", "sk_x")}`]) assert.equal(presentedKeyHash(header), null, String(header));
  });
  it("revoked and expired keys are refused, at the exact moment they expire too", () => {
    const key = { scopes: ["leads:read"] };
    assert.equal(keyRefusal(null, NOW), "UNKNOWN");
    assert.equal(keyRefusal(key, NOW), null);
    assert.equal(keyRefusal({ ...key, revokedAt: "2026-12-01T00:00:00Z", expiresAt: "2027-12-01T00:00:00Z" }, NOW), "REVOKED");
    assert.equal(keyRefusal({ ...key, expiresAt: new Date(NOW).toISOString() }, NOW), "EXPIRED");
    assert.equal(keyRefusal({ ...key, expiresAt: new Date(NOW + 1).toISOString() }, NOW), null);
  });
  it("a missing permission is named; one permission never implies another", () => {
    assert.deepEqual(missingScopes({ scopes: ["leads:write"] }, ["leads:read"]), ["leads:read"]);
    assert.deepEqual(missingScopes({ scopes: ["webhooks:manage", "leads:read"] }, ["webhooks:manage", "contacts:read"]), ["contacts:read"]);
    assert.deepEqual(missingScopes({ scopes: [...API_SCOPES] }, [...API_SCOPES]), []);
  });
  it("a new key needs a name and at least one known permission", () => {
    const good = { name: "Zapier", scopes: ["leads:read"], expiresInDays: null };
    assert.ok(createKeySchema.safeParse(good).success);
    for (const change of [{ name: " " }, { scopes: [] }, { scopes: ["admin"] }, { scopes: ["leads:read", "leads:read"] }, { expiresInDays: 7 }, { organizationId: "x" }]) assert.equal(createKeySchema.safeParse({ ...good, ...change }).success, false, JSON.stringify(change));
  });
});

describe("Webhook signatures", () => {
  const secret = generateSigningSecret(), body = JSON.stringify({ id: "1", name: "Zoë" });
  const header = webhookSignature(body, secret, NOW);
  it("a receiver can check the message with the documented formula", () => {
    const time = Math.floor(NOW / 1000);
    assert.equal(header, `t=${time},v1=${createHmac("sha256", secret).update(`${time}.${body}`).digest("hex")}`);
    assert.ok(verifyWebhookSignature(body, header, secret, NOW));
  });
  it("one changed byte, another secret, an old message or a malformed header fails", () => {
    assert.equal(verifyWebhookSignature(body.replace("1", "2"), header, secret, NOW), false);
    assert.equal(verifyWebhookSignature(body, header, generateSigningSecret(), NOW), false);
    assert.equal(verifyWebhookSignature(body, header, secret, NOW + 301_000), false);
    assert.equal(verifyWebhookSignature(body, header.replace(/^t=\d+/, `t=${Math.floor(NOW / 1000) + 1}`), secret, NOW), false, "the time is signed too");
    for (const bad of [null, "", "v1=abc", header.slice(0, -1), `${header}00`]) assert.equal(verifyWebhookSignature(body, bad, secret, NOW), false);
  });
});

describe("Stored signing secrets", () => {
  const company = "10000000-0000-4000-8000-000000000001", address = "20000000-0000-4000-8000-000000000002", vault = Buffer.alloc(32, 7);
  const sealed = sealSecret("whsec_x", vaultBinding(company.replaceAll("-", ""), address), vault);
  it("open for the same address however its IDs are written", () => {
    assert.equal(openSecret(sealed.ciphertext, sealed.keyId, vaultBinding(company, address.replaceAll("-", "").toUpperCase()), vault), "whsec_x");
  });
  it("do not open for another company or address", () => {
    assert.throws(() => openSecret(sealed.ciphertext, sealed.keyId, vaultBinding(address, address), vault));
    assert.throws(() => openSecret(sealed.ciphertext, sealed.keyId, vaultBinding(company, company), vault));
  });
});

describe("Webhook addresses", () => {
  it("only public https addresses with a domain name are accepted", () => {
    assert.ok(checkWebhookUrl("https://hooks.zapier.com/hooks/standard/1/abc/").ok);
    for (const url of ["http://example.com/", "https://example.com:8443/", "https://user:pw@example.com/", "https://127.0.0.1/", "https://2130706433/", "https://0x7f.1/", "https://[::1]/", "https://localhost/", "https://metadata/", "https://db.internal/", "https://printer.local/", "ftp://example.com", "javascript:alert(1)", "example.com", ""]) {
      assert.equal(checkWebhookUrl(url).ok, false, url);
    }
  });
  it("private, reserved and wrapped network addresses are not public", () => {
    for (const address of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111", "2a00:1450:4001:80b::200e"]) assert.ok(isPublicAddress(address), address);
    for (const address of ["0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "198.18.0.1", "224.0.0.1", "255.255.255.255",
      "::", "::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "fe80::1", "fd00::1", "ff02::1", "64:ff9b::a00:1", "2002:7f00:1::", "2001:db8::1", "2001::1", "not-an-ip"]) assert.equal(isPublicAddress(address), false, address);
  });
  it("a name with even one private address is refused", async () => {
    assert.deepEqual(await resolvePublic("x.test", async () => [{ address: "8.8.8.8", family: 4 }, { address: "10.0.0.1", family: 4 }]), { ok: false, errorCode: "PRIVATE_ADDRESS" });
    assert.deepEqual(await resolvePublic("x.test", async () => []), { ok: false, errorCode: "DNS" });
    assert.deepEqual(await resolvePublic("x.test", async () => { throw new Error("ENOTFOUND"); }), { ok: false, errorCode: "DNS" });
  });
});

describe("Sending a webhook", () => {
  const publicHost = async () => [{ address: "93.184.215.14", family: 4 }];
  const answering = (status: number, seen: Array<{ options: RequestOptions; body: string }> = []): Requester => async (options, body) => { seen.push({ options, body }); return status; };

  it("connects only to the address that was checked, and keeps the certificate name", async () => {
    const seen: Array<{ options: RequestOptions; body: string }> = [];
    const outcome = await sendWebhook("https://hooks.example.com/a?b=1", "{}", { "EstateOS-Event": "lead.created" }, { resolver: publicHost, requester: answering(200, seen) });
    assert.deepEqual(outcome, { delivered: true, status: 200 });
    const { options } = seen[0];
    assert.equal(options.servername, "hooks.example.com"); assert.equal(options.path, "/a?b=1"); assert.equal(options.port, 443); assert.equal(options.method, "POST");
    assert.equal((options.headers as Record<string, unknown>)["EstateOS-Event"], "lead.created");
    const pinned = await new Promise((resolve, reject) => options.lookup!("changed.example.com", { all: true }, (error, addresses) => error ? reject(error) : resolve(addresses)));
    assert.deepEqual(pinned, [{ address: "93.184.215.14", family: 4 }]);
  });
  it("never connects when the name points to a private machine", async () => {
    let called = false;
    const outcome = await sendWebhook("https://rebind.example.com/", "{}", {}, { resolver: async () => [{ address: "169.254.169.254", family: 4 }], requester: async () => { called = true; return 200; } });
    assert.deepEqual(outcome, { delivered: false, status: null, errorCode: "PRIVATE_ADDRESS" });
    assert.equal(called, false);
  });
  it("reports redirects, errors, broken connections, certificates and silence", async () => {
    const send = (requester: Requester, timeoutMs?: number) => sendWebhook("https://hooks.example.com/", "{}", {}, { resolver: publicHost, requester, timeoutMs });
    const failing = (code: string): Requester => async () => { throw Object.assign(new Error("x"), { code }); };
    assert.deepEqual(await send(answering(302)), { delivered: false, status: 302, errorCode: "REDIRECT" });
    assert.deepEqual(await send(answering(500)), { delivered: false, status: 500, errorCode: "HTTP_500" });
    assert.deepEqual(await send(failing("ECONNRESET")), { delivered: false, status: null, errorCode: "CONNECTION" });
    assert.deepEqual(await send(failing("CERT_HAS_EXPIRED")), { delivered: false, status: null, errorCode: "TLS" });
    const silent: Requester = options => new Promise((_, reject) => options.signal!.addEventListener("abort", () => reject(options.signal!.reason)));
    assert.deepEqual(await send(silent, 20), { delivered: false, status: null, errorCode: "TIMEOUT" });
    assert.deepEqual(await sendWebhook("https://hooks.example.com/", "{}", {}, { resolver: () => new Promise(() => undefined), requester: answering(200), timeoutMs: 20 }), { delivered: false, status: null, errorCode: "TIMEOUT" });
  });
});

describe("Delivery rules", () => {
  it("retries after 1, 5 and 30 minutes, then 2, 6 and 24 hours, then gives up", () => {
    const minutes = Array.from({ length: MAX_ATTEMPTS }, (_, index) => { const at = nextAttemptAt(index + 1, NOW); return at === null ? null : (Date.parse(at) - NOW) / 60_000; });
    assert.deepEqual(minutes, [1, 5, 30, 120, 360, 1440, null]);
  });
  it("switches an address off when it says it is gone, or after three days of failures", () => {
    const at = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
    assert.equal(switchOffReason(classifyResponse(410), null, NOW), "GONE");
    assert.equal(switchOffReason(classifyResponse(500), null, NOW), null);
    assert.equal(switchOffReason(classifyResponse(500), at(2.9), NOW), null);
    assert.equal(switchOffReason(classifyResponse(500), at(3), NOW), "FAILING");
    assert.equal(switchOffReason(classifyResponse(204), at(9), NOW), null);
  });
  it("one busy address cannot take the whole batch", () => {
    const row = (endpointId: string, id: number) => ({ organizationId: "a", id: String(id), endpointId, attempts: 0 });
    const lanes = shareOut([...Array.from({ length: 50 }, (_, index) => row("busy", index)), row("quiet", 99)]);
    assert.deepEqual(lanes.map(lane => lane.length), [20, 1]);
    assert.deepEqual(lanes[0].slice(0, 3).map(item => item.id), ["0", "1", "2"], "in order");
  });
  it("every error has a plain explanation", () => {
    assert.equal(deliveryErrorLabel("HTTP_503"), "The address answered with error 503");
    for (const code of ["GONE", "TIMEOUT", "PRIVATE_ADDRESS", "KEY_UNAVAILABLE"]) assert.notEqual(deliveryErrorLabel(code), deliveryErrorLabel("SOMETHING_NEW"));
  });
});

describe("Events", () => {
  it("each event has a label and needs the permission that reads its record", () => {
    for (const event of WEBHOOK_EVENTS) { assert.ok(WEBHOOK_EVENT_LABELS[event]); assert.notEqual(eventScope(event), "webhooks:manage"); }
    assert.equal(eventRecordKind("website_form.submitted"), "lead");
    assert.deepEqual([eventScope("viewing.completed"), eventScope("contact.created"), eventScope("listing.created"), eventScope("lead.assigned")], ["leads:read", "contacts:read", "inventory:read", "leads:read"]);
    assert.equal(createWebhookSchema.safeParse({ name: "Our system", url: "https://example.com", events: ["task.overdue"] }).success, false, "an event that is not offered");
  });
  it("a deal's message names the stage before and after, and never its commission, documents, notes or the client's contact details", () => {
    const row = { id: "4f2a91c0-0000-4000-8000-000000000001", type: "READY_SALE", status: "WON", stage: "TRANSFERRED", price: 2_000_000, currency: "AED", lead_id: "l1", client_name: "Test Buyer", property_text: "Unit 5" };
    const message = webhookMessage({ id: "e1", type: "deal.won", createdAt: "x", payload: { leadId: "l1", previousStage: "NOC_RECEIVED", stage: "TRANSFERRED", previousStatus: "OPEN", status: "WON", commission: 1 } }, row, ORIGIN);
    assert.deepEqual(message.change, { previousStatus: "OPEN", status: "WON", previousStage: "NOC_RECEIVED", stage: "TRANSFERRED" });
    const deal = (message.data as { deal: Record<string, unknown> }).deal;
    assert.equal(deal.reference, "D-4F2A91C0"); assert.equal(deal.price, 2_000_000); assert.equal(deal.url, `${ORIGIN}/deals/${row.id}`);
    assert.deepEqual(deal.client, { leadId: "l1", fullName: "Test Buyer" });
    assert.doesNotMatch(JSON.stringify(message), /commission|document|note|email":"|phone/i);
    assert.equal(webhookMessage({ id: "e2", type: "deal.created", createdAt: "x", payload: { leadId: "l1", stage: "OFFER", status: "OPEN" } }, row, ORIGIN).change, null);
    for (const event of ["deal.created", "deal.stage_changed", "deal.won", "deal.lost", "deal.reopened"] as const) assert.equal(eventScope(event), "deals:read");
    assert.deepEqual(missingScopes({ scopes: ["leads:read", "webhooks:manage"] }, ["deals:read"]), ["deals:read"], "an older key does not gain it");
    assert.equal(listDealsSchema.safeParse({ stage: "OFFER" }).success, false); assert.equal(listDealsSchema.safeParse({ status: "WON", type: "RENTAL" }).success, true);
  });
  it("a message keeps the event's ID, says what changed, and sends no other fact of the event", () => {
    const message = webhookMessage({ id: "e1", type: "lead.status_changed", createdAt: "2026-12-26T08:00:00Z", payload: { previousStatus: "NEW", status: "WON", internal: "secret" } }, { id: "l1", full_name: "Test Buyer", status: "WON" }, ORIGIN);
    assert.equal(message.id, "e1"); assert.deepEqual(message.change, { previousStatus: "NEW", status: "WON" });
    assert.deepEqual(Object.keys(message.data), ["lead"]);
    assert.ok(!JSON.stringify(message).includes("secret"));
    assert.equal(webhookMessage({ id: "e2", type: "viewing.completed", createdAt: "x", payload: { leadId: "l1" } }, { id: "v1" }, ORIGIN).change, null);
  });
});

describe("Records", () => {
  it("only listed fields leave, even when the row has more", () => {
    const extra = { id: "1", internal_notes: "SECRET", unit_number: "SECRET", nationality: "SECRET", address: "SECRET", ownership_reference: "SECRET", notes: "SECRET", deposit_minor: "SECRET", commission: "SECRET", lead_email: "SECRET", lead_phone: "SECRET" };
    for (const present of [leadRecord, contactRecord, listingRecord, dealRecord]) assert.ok(!JSON.stringify(present(extra, ORIGIN)).includes("SECRET"));
  });
  it("numbers may arrive as text; empty values become null; links open the record", () => {
    const lead = leadRecord({ id: "l1", budget_min: "1500000.00", budget_max: null, email: "", agent_email: "agent@example.test", agent_name: null }, ORIGIN);
    assert.equal(lead.budgetMin, 1_500_000); assert.equal(lead.budgetMax, null); assert.equal(lead.email, null);
    assert.deepEqual(lead.agent, { name: null, email: "agent@example.test" }); assert.equal(lead.url, `${ORIGIN}/leads/l1`);
    assert.equal(leadRecord({ id: "l2" }, ORIGIN).agent, null);
  });
  it("pages continue after the last row shown, and end without a cursor", () => {
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`, at = "2026-12-26T08:00:00.123456Z";
    const rows = [1, 2, 3].map(n => ({ id: id(n), created_at: at }));
    const page = pageOf(rows, 2);
    assert.equal(page.items.length, 2); assert.deepEqual(decodeCursor(page.nextCursor!), { at, id: id(2) });
    assert.equal(pageOf(rows, 3).nextCursor, null); assert.equal(pageOf([], 3).nextCursor, null);
    for (const bad of ["", "abc", Buffer.from("[1,2]").toString("base64url"), encodeCursor({ at: "now()", id: id(1) }), encodeCursor({ at, id: "1 OR 1=1" })]) assert.equal(decodeCursor(bad), null, bad);
  });
});

describe("API input", () => {
  it("a lead needs a name and a way to reach the person; empty fields mean not given", () => {
    const lead = createApiLeadSchema.parse({ fullName: " Test Buyer ", email: "Buyer@Example.TEST", phone: "", budgetMin: "1000000", transactionType: "buy", note: "  " });
    assert.equal(lead.fullName, "Test Buyer"); assert.equal(lead.email, "Buyer@example.test"); assert.equal(lead.phone, undefined); assert.equal(lead.budgetMin, 1_000_000);
    assert.equal(lead.transactionType, "BUY"); assert.equal(lead.note, undefined);
    const problem = (input: object) => { const result = createApiLeadSchema.safeParse(input); return result.success ? null : firstProblem(result.error); };
    assert.equal(problem({ fullName: "Test Buyer" }), "Send an email address or a phone number.");
    assert.equal(problem({ fullName: "Test Buyer", email: "nope" }), "email: Enter a valid email address.");
    assert.equal(problem({ email: "a@example.test" }), "fullName: Enter the person's name.");
    assert.equal(problem({ fullName: "Test Buyer", phone: "+971501234567", budgetMin: 5, budgetMax: 1 }), "budgetMax must be at least budgetMin.");
  });
  it("a caller can never choose the company, the agent or the status", () => {
    for (const field of ["organizationId", "assignedMembershipId", "status", "createdByUid"]) {
      const result = createApiLeadSchema.safeParse({ fullName: "Test Buyer", email: "a@example.test", [field]: "x" });
      assert.ok(!result.success); assert.equal(firstProblem(result.error), `Unknown field: ${field}.`);
    }
  });
  it("filters accept a phone number with its plus sign lost on the way, and refuse an ambiguous one", () => {
    assert.equal(listLeadsSchema.parse({ phone: " 971501234567" }).phone, "+971501234567");
    assert.equal(listLeadsSchema.parse({ phone: "050 123 4567" }).phone, "+971501234567");
    assert.equal(listLeadsSchema.safeParse({ phone: "0012" }).success, false);
    assert.equal(listLeadsSchema.safeParse({ limit: "500" }).success, false);
    assert.equal(listLeadsSchema.safeParse({ cursor: "abc" }).success, false);
    assert.equal(listLeadsSchema.parse({}).limit, 25);
  });
  it("an Idempotency-Key is short and printable", () => {
    assert.ok(idempotencyKeySchema.safeParse("typeform-response-123").success);
    for (const bad of ["", "a b", "x".repeat(201), "é"]) assert.equal(idempotencyKeySchema.safeParse(bad).success, false);
  });
});

describe("The Integrations screen", () => {
  const none: OverviewRows = { channels: [], metaPages: [], metaAdAccounts: [], adPlatformAccounts: [], callProviders: [], portals: [], webhooks: [], keys: [] };
  const find = (rows: Partial<OverviewRows>, id: string) => integrationApps({ ...none, ...rows }).find(app => app.id === id)!;
  it("nothing is connected without a record, and the two WhatsApp providers are told apart", () => {
    assert.deepEqual([find({}, "gupshup").state, find({}, "gupshup").href], ["NOT_CONNECTED", "/inbox/settings"]);
    assert.match(find({}, "gupshup").note!, /Not tested with a live Gupshup account/);
    const one = { channels: [{ provider: "GUPSHUP", connectionStatus: "VERIFIED" }] };
    assert.deepEqual([find(one, "gupshup").state, find(one, "gupshup").summary, find(one, "whatsapp").state], ["CONNECTED", "1 number", "NOT_CONNECTED"]);
    assert.ok(!integrationApps(none).some(app => app.state === "CONNECTED"), "nothing is shown as connected without a record");
  });
  it("shows what the records say: saved but unverified details are not a connection, and one problem needs attention", () => {
    assert.equal(find({ channels: [{ provider: "WHATSAPP_CLOUD", connectionStatus: "CONFIGURED" }] }, "whatsapp").state, "NOT_CONNECTED");
    const channels = [{ provider: "GMAIL", connectionStatus: "VERIFIED", lastEventAt: "2026-12-01T00:00:00Z" }, { provider: "MICROSOFT_365", connectionStatus: "ERROR", lastEventAt: "2026-12-02T00:00:00Z" }, { provider: "MICROSOFT_365", connectionStatus: "VERIFIED", lastEventAt: null }];
    const gmail = find({ channels }, "gmail"), microsoft = find({ channels }, "microsoft-365");
    assert.deepEqual([gmail.state, gmail.summary, gmail.lastActivityAt], ["CONNECTED", "1 mailbox", "2026-12-01T00:00:00Z"]);
    assert.deepEqual([microsoft.state, microsoft.summary, microsoft.lastActivityAt], ["ATTENTION", "2 mailboxes", "2026-12-02T00:00:00Z"], "one app's problem is not shown on the other");
    assert.equal(find({ metaPages: [{ status: "ACTIVE" }] }, "meta-lead-ads").summary, "1 Page");
  });
  it("keeps Meta's and Google's ad accounts apart", () => {
    const rows = { metaAdAccounts: [{ status: "NEEDS_RECONNECT" }], adPlatformAccounts: [{ platform: "GOOGLE", status: "CONNECTED" }, { platform: "TIKTOK", status: "NEEDS_RECONNECT" }] };
    assert.deepEqual([find(rows, "meta-ads").state, find(rows, "google-ads").state, find(rows, "google-ads").summary], ["ATTENTION", "CONNECTED", "1 ad account"]);
  });
  it("counts only Zapier's own addresses as Zapier", () => {
    assert.ok(isZapierUrl("https://hooks.zapier.com/x"));
    for (const url of ["https://zapier.com.evil.test/", "https://notzapier.com/", "nonsense"]) assert.equal(isZapierUrl(url), false);
    assert.equal(find({ webhooks: [{ url: "https://example.com/", status: "ACTIVE" }, { url: "https://hooks.zapier.com/1", status: "OFF" }] }, "zapier").state, "NOT_CONNECTED");
  });
  it("a Zapier key that works and has been used is a connection, even when no Zap listens for events", () => {
    const key = { name: "My Zapier key", working: true, lastUsedAt: "2026-12-26T12:00:00Z" };
    const app = find({ keys: [key] }, "zapier");
    assert.deepEqual([app.state, app.summary, app.lastActivityAt], ["CONNECTED", "1 key in use", key.lastUsedAt]);
    for (const change of [{ working: false }, { lastUsedAt: null }, { name: "Website form" }]) assert.equal(find({ keys: [{ ...key, ...change }] }, "zapier").state, "NOT_CONNECTED", JSON.stringify(change));
    assert.equal(find({ keys: [key], webhooks: [{ url: "https://hooks.zapier.com/1", status: "ACTIVE", lastDeliveredAt: null }] }, "zapier").summary, "1 event subscription");
  });
});

describe("Leads from connected apps in the CRM", () => {
  it("have their own channel and timeline entry", () => {
    assert.ok(LEAD_CHANNELS.includes("API")); assert.equal(LEAD_CHANNEL_LABELS.API, "Connected app");
    assert.equal(leadActivityLabel("API_LEAD_CAPTURED"), "Lead received from a connected app");
    assert.equal(leadActivityActor({ kind: "API_LEAD_CAPTURED", actor: null }), "From a connected app");
    assert.equal(leadActivityDescription({ kind: "API_LEAD_CAPTURED", metadata: { app: "Zapier", source: "Typeform" } }, []), "Sent by Zapier, source Typeform.");
    assert.equal(leadActivityDescription({ kind: "API_LEAD_CAPTURED", metadata: { app: "Zapier", source: "Zapier" } }, []), "Sent by Zapier.");
  });
  const sources = [{ id: "10000000-0000-4000-8000-000000000001", name: "Connected apps (API)", sourceType: "API" }, { id: "20000000-0000-4000-8000-000000000002", name: "Referral", sourceType: "MANUAL" }];
  it("show the source the app sent; other leads keep the name from the source list", () => {
    assert.equal(leadSourceName({ sourceId: sources[0].id, source: "Zapier test" }, sources), "Zapier test");
    assert.equal(leadSourceName({ sourceId: sources[0].id, source: null }, sources), "Connected apps (API)");
    assert.equal(leadSourceName({ sourceId: sources[1].id, source: "old text" }, sources), "Referral");
    assert.equal(leadSourceName({ sourceId: null, source: "Walk-in" }, sources), "Walk-in");
    assert.equal(leadSourceName({}, sources), null);
  });
  it("keep the sent source when the lead is edited, until another source is chosen", () => {
    const current = { sourceId: sources[0].id.replaceAll("-", ""), source: "Zapier test", leadSource: { sourceType: "API" } };
    assert.equal(sourceAfterEdit({ sourceId: sources[0].id, source: sources[0].name }, current), "Zapier test");
    assert.equal(sourceAfterEdit({ sourceId: sources[1].id, source: "Referral" }, current), "Referral");
    assert.equal(sourceAfterEdit({ sourceId: null, source: null }, current), null);
    assert.equal(sourceAfterEdit({ sourceId: sources[1].id, source: "Referral" }, { sourceId: sources[1].id, source: "old text", leadSource: { sourceType: "MANUAL" } }), "Referral");
  });
});

describe("Lead history", () => {
  it("has a heading for every kind of entry the database writes for a lead", () => {
    const kinds = new Set<string>();
    for (const folder of ["connector", "connector-messaging", "connector-integrations"]) {
      const path = join(process.cwd(), "dataconnect", folder);
      for (const file of readdirSync(path).filter(name => name.endsWith(".gql"))) {
        for (const insert of readFileSync(join(path, file), "utf8").split(/\bactivity_insert\(/).slice(1)) {
          const kind = /^[^@]*?\bkind: ([A-Z_]+)/.exec(insert);
          if (kind && /\bleadId(_expr)?:/.test(insert.split("})")[0])) kinds.add(kind[1]);
        }
      }
    }
    assert.ok(kinds.size > 20, `${kinds.size} kinds found`);
    assert.deepEqual([...kinds].filter(kind => leadActivityLabel(kind) === "Lead activity"), []);
  });
  it("explains AI calls in words, and shows nothing for a reason it does not know", () => {
    assert.equal(leadActivityDescription({ kind: "AI_CALL_SKIPPED", metadata: { reason: "NO_NUMBER" } }, []), "The lead has no valid phone number.");
    assert.equal(leadActivityDescription({ kind: "AI_CALL_SKIPPED", metadata: { reason: "NEW_REASON" } }, []), null);
    assert.equal(leadActivityDescription({ kind: "AI_CALL_COMPLETED", metadata: { outcome: "NO_ANSWER" } }, []), "No answer.");
    assert.equal(leadActivityActor({ kind: "AI_CALL_SKIPPED", actor: { uid: "u", displayName: "Someone" } }), "AI calling");
  });
});

// The Zapier app has its own dependencies and tests (integrations/zapier); these files of it need none.
describe("The Zapier app follows this API", () => {
  const load = createRequire(join(process.cwd(), "integrations", "zapier", "package.json"));
  type Shape = Record<string, unknown>;
  const shape = (value: unknown): unknown => value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]).sort()) : null;

  it("its sample records have exactly the API's fields", () => {
    const samples = load("./lib/samples") as Record<string, Shape>, row = { agent_name: "x" };
    const presenters = { lead: leadRecord, contact: contactRecord, listing: listingRecord, viewing: viewingRecord, deal: dealRecord };
    assert.deepEqual(Object.keys(samples).sort(), Object.keys(presenters).sort());
    for (const [kind, present] of Object.entries(presenters)) assert.deepEqual(shape(samples[kind]), shape(present(row, ORIGIN)), kind);
  });
  it("its lead form sends only fields the API accepts, and offers all of them", () => {
    const { operation } = load("./creates/create-lead") as { operation: { inputFields: Array<{ key: string }> } };
    assert.deepEqual(operation.inputFields.map(field => field.key).filter(key => key !== "uniqueId").sort(), Object.keys(createApiLeadSchema.shape).sort());
  });
  it("its triggers listen to events the API offers", async () => {
    const triggers = load("./triggers") as Record<string, { noun: string; operation: { performSubscribe: (z: object, bundle: object) => Promise<Shape> } }>;
    process.env.ESTATEOS_URL = ORIGIN;
    for (const [key, trigger] of Object.entries(triggers)) {
      let sent: { url?: string; body?: unknown } = {};
      await trigger.operation.performSubscribe({ request: async (options: typeof sent) => { sent = options; return { data: { data: { id: "w1" } } }; } }, { targetUrl: "https://hooks.zapier.com/x" });
      assert.equal(sent.url, `${ORIGIN}/api/v1/webhooks`);
      const input = apiWebhookSchema.parse(sent.body);
      assert.equal(eventRecordKind(input.event), trigger.noun.toLowerCase(), key);
    }
  });
});
