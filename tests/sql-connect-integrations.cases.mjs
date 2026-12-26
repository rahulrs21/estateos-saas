import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 8A/8B: API keys, the public API's reads and lead capture, and the webhook queue (docs/PUBLIC_API.md). Synthetic data only.
const uuid = value => String(value).replaceAll("-", "").toLowerCase();
const hash = value => createHash("sha256").update(value).digest("hex");
const ALL = ["leads:read", "leads:write", "contacts:read", "inventory:read", "webhooks:manage"];
const later = ms => new Date(Date.now() + ms).toISOString();

export function registerIntegrationCases({ sdk, run, forbidden, dc }) {
  describe("Phase 8 integrations", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const admin = async (query, variables = {}) => (await dc.executeGraphql(query, { variables })).data;
    const createKey = async (changes = {}) => {
      const key = { organizationId: f.orgA, id: randomUUID(), actorUid: "owner-a", name: "Test app", prefix: "eos_test", keyHash: hash(randomUUID()), scopes: ALL, expiresAt: null, ...changes };
      await server(sdk.createApiKey, key);
      return key;
    };
    const createEndpoint = async (changes = {}) => {
      const endpoint = { organizationId: f.orgA, id: randomUUID(), actorUid: "owner-a", apiKeyId: null, name: "Test hook", url: "https://hooks.example.com/x", events: ["lead.created"], secretCiphertext: "sealed-test-value", secretKeyId: "k1", host: "hooks.example.com", ...changes };
      await server(sdk.createWebhookEndpoint, endpoint);
      return endpoint;
    };
    const endpointState = async id => (await admin("query ($o: UUID!, $id: UUID!) { webhookEndpoint(key: {organizationId: $o, id: $id}) {status offReason createdByUid} }", { o: f.orgA, id })).webhookEndpoint;
    const deliveriesOf = async endpointId => (await admin("query ($id: UUID!) { webhookDeliveries(where: {endpointId: {eq: $id}}, orderBy: [{createdAt: ASC}]) {organizationId id eventId eventType targetId status attempts errorCode} }", { id: endpointId })).webhookDeliveries;
    const emit = async (organizationId, triggerType, targetId) => uuid((await admin("mutation ($o: UUID!, $t: String!, $id: UUID!) { automationEvent_insert(data: {organizationId: $o, triggerType: $t, targetType: \"LEAD\", targetId: $id}) }", { o: organizationId, t: triggerType, id: targetId })).automationEvent_insert.id);
    const queue = () => server(sdk.queueWebhookDeliveries, { limit: 500 });
    const setRole = (organizationId, id, role, status = "ACTIVE") => admin("mutation ($o: UUID!, $id: UUID!, $role: MembershipRole!, $status: MembershipStatus!) { membership_update(key: {organizationId: $o, id: $id}, data: {role: $role, status: $status}) }", { o: organizationId, id, role, status });

    let key, sourceId;
    const capture = (changes = {}) => server(sdk.captureApiLead, {
      organizationId: f.orgA, apiKeyId: key.id, sourceId, sourceLabel: "Typeform", fullName: "Api Buyer", email: `api-${randomUUID().slice(0, 8)}@example.test`, phone: null, normalizedEmail: null, normalizedPhone: null,
      contactId: null, hasExistingContact: false, currency: "AED", note: null, hasNote: false, assignedMembershipId: null, distributionRuleId: null, expectedCursorVersion: null, hasAutoAssignment: false, hasDistributionAttempt: false,
      platform: "direct", hasIdempotencyKey: false, ...changes,
    });
    const readLeads = (changes = {}) => server(sdk.apiLeads, { organizationId: f.orgA, actorUid: "owner-a", limit: 100, ...changes }).then(data => data.leads);

    before(async () => {
      key = await createKey();
      for (const organizationId of [f.orgA, f.orgB]) await server(sdk.registerApiLeadSource, { organizationId });
      sourceId = (await server(sdk.apiLeadSource, { organizationId: f.orgA })).source.id;
    });

    it("members can never call the integrations operations themselves, whatever their role", async () => {
      await forbidden(sdk.integrationsOverview, "owner-a", { organizationId: f.orgA, actorUid: "owner-a" });
      await forbidden(sdk.apiKeyByHash, "owner-a", { keyHash: key.keyHash });
      await forbidden(sdk.apiLeads, "owner-a", { organizationId: f.orgA, actorUid: "owner-a", limit: 1 });
      await forbidden(sdk.createApiKey, "owner-a", { ...key, id: randomUUID(), keyHash: hash("direct") });
      await forbidden(sdk.queueWebhookDeliveries, "owner-a", { limit: 1 });
    });

    it("only an active owner or administrator of the company manages keys and webhooks", async () => {
      for (const actorUid of ["agent-a", "owner-b", "nobody"]) {
        await assert.rejects(() => createKey({ actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
        await assert.rejects(() => createEndpoint({ actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
        await assert.rejects(() => server(sdk.integrationsOverview, { organizationId: f.orgA, actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
        await assert.rejects(() => server(sdk.revokeApiKey, { organizationId: f.orgA, id: key.id, actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
      }
      assert.ok(await createKey({ actorUid: "admin-a" }));
    });

    it("a company never sees or changes another company's keys and webhooks", async () => {
      const endpoint = await createEndpoint();
      const other = await server(sdk.integrationsOverview, { organizationId: f.orgB, actorUid: "owner-b" });
      assert.deepEqual([other.apiKeys.length, other.webhooks.length], [0, 0]);
      const scope = { organizationId: f.orgB, actorUid: "owner-b" };
      await assert.rejects(() => server(sdk.revokeApiKey, { ...scope, id: key.id }), /API_KEY_NOT_FOUND/);
      await assert.rejects(() => server(sdk.setWebhookEndpointStatus, { ...scope, id: endpoint.id, status: "OFF", turnOn: false }), /WEBHOOK_NOT_FOUND/);
      await assert.rejects(() => server(sdk.deleteWebhookEndpoint, { ...scope, id: endpoint.id, apiKeyId: null }), /WEBHOOK_NOT_FOUND/);
      await assert.rejects(() => server(sdk.webhookDeliveries, { ...scope, endpointId: endpoint.id }), /WEBHOOK_NOT_FOUND/);
      await assert.rejects(() => createEndpoint({ ...scope, apiKeyId: key.id }), "company A's key");
      const found = (await server(sdk.apiKeyByHash, { keyHash: key.keyHash })).key;
      assert.equal(uuid(found.organizationId), uuid(f.orgA));
      const mine = await server(sdk.integrationsOverview, { organizationId: f.orgA, actorUid: "owner-a" });
      assert.ok(!JSON.stringify(mine).includes(key.keyHash) && !JSON.stringify(mine).includes("sealed-test-value"), "no hash or secret on the screen");
    });

    it("the API reads only the key's company, and nothing once its creator lost the role", async () => {
      const rows = await readLeads();
      const ids = rows.map(row => uuid(row.id));
      assert.ok(ids.includes(uuid(f.leadA))); assert.ok(!ids.includes(uuid(f.leadB)));
      assert.deepEqual(await readLeads({ leadId: f.leadB }), [], "company B's lead by its ID");
      for (const actorUid of ["agent-a", "owner-b", "nobody"]) {
        assert.deepEqual(await readLeads({ actorUid }), [], actorUid);
        assert.deepEqual((await server(sdk.apiContacts, { organizationId: f.orgA, actorUid, limit: 5 })).contacts, []);
        assert.deepEqual((await server(sdk.apiListings, { organizationId: f.orgA, actorUid, limit: 5 })).listings, []);
        assert.deepEqual((await server(sdk.apiViewings, { organizationId: f.orgA, actorUid, limit: 5 })).viewings, []);
      }
      assert.ok((await server(sdk.apiKeyCreator, { organizationId: f.orgA, uid: "admin-a" })).membership);
      await setRole(f.orgA, f.memberAdminA, "ADMIN", "SUSPENDED");
      try {
        assert.equal((await server(sdk.apiKeyCreator, { organizationId: f.orgA, uid: "admin-a" })).membership, null);
        assert.deepEqual(await readLeads({ actorUid: "admin-a" }), []);
      } finally { await setRole(f.orgA, f.memberAdminA, "ADMIN"); }
    });

    it("contacts, listings and viewings can be read for the company", async () => {
      const scope = { organizationId: f.orgA, actorUid: "owner-a", limit: 50 };
      const [contacts, listings, viewings] = [(await server(sdk.apiContacts, scope)).contacts, (await server(sdk.apiListings, scope)).listings, (await server(sdk.apiViewings, scope)).viewings];
      assert.ok(contacts.length > 0);
      for (const row of [...contacts, ...listings, ...viewings]) assert.match(row.created_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/);
      const text = JSON.stringify([contacts, listings, viewings]);
      for (const column of ["internal_notes", "unit_number", "nationality", "ownership_reference"]) assert.ok(!text.includes(column), column);
    });

    it("an app's lead gets a contact, source, history, workflow events and attribution", async () => {
      const created = await capture({ fullName: "Full Buyer", email: "full.buyer@example.test", normalizedEmail: "full.buyer@example.test", phone: "+971500000777", normalizedPhone: "+971500000777", note: "Prefers mornings", hasNote: true,
        utmCampaign: "Marina Launch", campaignKey: "marina launch", budgetMin: 1000000 });
      const leadId = created.lead.id;
      const [row] = await readLeads({ leadId });
      assert.deepEqual([row.full_name, row.status, row.channel, row.campaign, row.source, row.budget_min], ["Full Buyer", "NEW", "API", "Marina Launch", "Connected apps (API)", 1000000]);
      const detail = await run(sdk.getLead, "owner-a", { organizationId: f.orgA, leadId });
      assert.equal(detail.lead.source, "Typeform");
      const facts = await admin("query ($id: UUID!) { activities(where: {leadId: {eq: $id}}) {kind note} automationEvents(where: {targetId: {eq: $id}}) {triggerType origin} }", { id: leadId });
      assert.deepEqual(facts.activities.map(item => item.kind).sort(), ["API_LEAD_CAPTURED", "LEAD_NOTE_ADDED"]);
      assert.deepEqual(facts.automationEvents, [{ triggerType: "lead.created", origin: "API" }]);
      // The same person again: one contact, found by email in any case and by phone.
      await capture({ fullName: "Full Buyer", email: "full.buyer@example.test", normalizedEmail: "full.buyer@example.test", contactId: row.contact_id, hasExistingContact: true });
      assert.equal((await readLeads({ email: "FULL.buyer@example.test" })).length, 2);
      assert.equal((await readLeads({ phone: "+971500000777" })).length, 2);
      assert.equal((await server(sdk.apiContacts, { organizationId: f.orgA, actorUid: "owner-a", email: "full.buyer@example.test", limit: 5 })).contacts.length, 1);
    });

    it("a key without the permission, revoked, expired, from another company or with a demoted creator adds nothing", async () => {
      const count = async () => (await readLeads()).length, start = await count();
      const reader = await createKey({ scopes: ["leads:read"] }), expired = await createKey({ expiresAt: later(-1000) }), revoked = await createKey(), demoted = await createKey({ actorUid: "admin-a" });
      await server(sdk.revokeApiKey, { organizationId: f.orgA, id: revoked.id, actorUid: "owner-a" });
      for (const bad of [reader, expired, revoked]) await assert.rejects(() => capture({ apiKeyId: bad.id }), /API_KEY_UNAVAILABLE/);
      await setRole(f.orgA, f.memberAdminA, "AGENT");
      try { await assert.rejects(() => capture({ apiKeyId: demoted.id }), /API_KEY_UNAVAILABLE/); } finally { await setRole(f.orgA, f.memberAdminA, "ADMIN"); }
      const sourceB = (await server(sdk.apiLeadSource, { organizationId: f.orgB })).source.id;
      await assert.rejects(() => capture({ organizationId: f.orgB, sourceId: sourceB }), /API_KEY_UNAVAILABLE/, "company A's key in company B");
      await assert.rejects(() => capture({ sourceId: sourceB }), /API_LEAD_INVALID/, "company B's lead source");
      await assert.rejects(() => capture({ email: null }), /API_LEAD_INVALID/, "no way to reach the person");
      assert.equal(await count(), start);
    });

    it("the same Idempotency-Key never makes a second lead, even at the same moment", async () => {
      const keyHash = hash(randomUUID()), email = `once-${randomUUID().slice(0, 8)}@example.test`;
      const once = () => capture({ email, hasIdempotencyKey: true, idempotencyKeyHash: keyHash, requestHash: hash("body") });
      const results = await Promise.allSettled([once(), once(), once()]);
      assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
      await assert.rejects(once);
      const leads = await readLeads({ email });
      assert.equal(leads.length, 1);
      const saved = (await server(sdk.findApiIdempotencyKey, { organizationId: f.orgA, apiKeyId: key.id, keyHash })).request;
      assert.equal(uuid(saved.leadId), uuid(leads[0].id)); assert.equal(saved.requestHash, hash("body"));
      const second = await createKey();
      assert.equal((await server(sdk.findApiIdempotencyKey, { organizationId: f.orgA, apiKeyId: second.id, keyHash })).request, null, "each key has its own");
    });

    it("pages cover every lead once, newest first", async () => {
      const all = (await readLeads()).map(row => row.id), seen = [];
      let last = null;
      do {
        const page = await readLeads({ limit: 3, beforeAt: last?.created_at ?? null, beforeId: last?.id ?? null });
        seen.push(...page.map(row => row.id)); last = page.length === 3 ? page.at(-1) : null;
      } while (last);
      assert.deepEqual(seen, all); assert.equal(new Set(seen).size, seen.length);
    });

    it("an event goes once to each address of its own company that listens for it", async () => {
      const mine = await createEndpoint(), assigned = await createEndpoint({ events: ["lead.assigned"] }), theirs = await createEndpoint({ organizationId: f.orgB, actorUid: "owner-b" });
      assert.deepEqual((await queue(), await deliveriesOf(mine.id)), [], "nothing from before it was added");
      const eventId = await emit(f.orgA, "lead.created", f.leadA);
      await Promise.all([queue(), queue()]); await queue();
      const rows = await deliveriesOf(mine.id);
      assert.deepEqual(rows.map(row => [uuid(row.eventId), row.status, row.attempts]), [[eventId, "PENDING", 0]]);
      assert.deepEqual([await deliveriesOf(assigned.id), await deliveriesOf(theirs.id)], [[], []]);
      const other = await emit(f.orgB, "lead.created", f.leadB);
      await queue();
      assert.deepEqual((await deliveriesOf(theirs.id)).map(row => uuid(row.eventId)), [other]);
      assert.equal((await deliveriesOf(mine.id)).length, 1);
    });

    it("nothing is queued for an address that is off, or whose key or creator can no longer act", async () => {
      const off = await createEndpoint(), expiring = await createKey({ expiresAt: later(1500) }), byKey = await createEndpoint({ apiKeyId: expiring.id }), byAdmin = await createEndpoint({ actorUid: "admin-a" });
      await server(sdk.setWebhookEndpointStatus, { organizationId: f.orgA, id: off.id, actorUid: "owner-a", status: "OFF", turnOn: false });
      await setRole(f.orgA, f.memberAdminA, "ADMIN", "SUSPENDED");
      try {
        await new Promise(resolve => setTimeout(resolve, 1700));
        await emit(f.orgA, "lead.created", f.leadA); await queue();
        for (const endpoint of [off, byKey, byAdmin]) assert.deepEqual(await deliveriesOf(endpoint.id), []);
      } finally { await setRole(f.orgA, f.memberAdminA, "ADMIN"); }
      await server(sdk.setWebhookEndpointStatus, { organizationId: f.orgA, id: off.id, actorUid: "admin-a", status: "ACTIVE", turnOn: true });
      await queue();
      assert.deepEqual(await deliveriesOf(off.id), [], "events from while it was off are not sent later");
      assert.equal((await endpointState(off.id)).createdByUid, "admin-a", "it now acts for the member who switched it on");
    });

    it("one worker takes a delivery, and only that attempt can write its result", async () => {
      const endpoint = await createEndpoint();
      await emit(f.orgA, "lead.created", f.leadA); await queue();
      const [row] = await deliveriesOf(endpoint.id), scope = { organizationId: f.orgA, id: row.id };
      const due = async at => (await server(sdk.dueWebhookDeliveries, { now: at, limit: 200 })).deliveries.some(item => uuid(item.id) === uuid(row.id));
      assert.ok(await due(later(1000)));
      const claim = (expectedAttempts, now = later(1000)) => server(sdk.claimWebhookDelivery, { ...scope, expectedAttempts, now, leaseUntil: later(60_000) }).then(data => data.claimed);
      const claims = await Promise.all([claim(0), claim(0), claim(0)]);
      assert.equal(claims.filter(Boolean).length, 1);
      assert.equal(await due(later(1000)), false); assert.equal(await claim(1), null, "it is taken");
      const finish = (attempt, status, nextAttemptAt = later(60_000)) => server(sdk.finishWebhookDelivery, { ...scope, attempt, status, responseStatus: 500, errorCode: "HTTP_500", nextAttemptAt, deliveredAt: null }).then(data => data.finished);
      assert.equal(await finish(7, "DELIVERED"), null, "another attempt's result");
      assert.ok(await finish(1, "PENDING")); assert.equal(await finish(1, "DELIVERED"), null, "a result is written once");
      assert.equal(await due(later(1000)), false, "waits for its retry time"); assert.ok(await due(later(61_000)));
      assert.ok(await claim(1, later(61_000)));
      assert.ok(await due(later(120_000)), "taken over after its worker stopped");
      const context = (await server(sdk.webhookDeliveryContext, scope)).delivery;
      assert.equal(context.endpoint.url, endpoint.url); assert.equal((await server(sdk.webhookDeliveryContext, { ...scope, organizationId: f.orgB })).delivery, null);
    });

    it("an address that is gone is switched off with a notice, its waiting messages fail, and one can be sent again later", async () => {
      const endpoint = await createEndpoint();
      await emit(f.orgA, "lead.created", f.leadA); await queue();
      const off = { organizationId: f.orgA, id: endpoint.id, reason: "GONE", errorCode: "GONE", title: "A webhook was switched off", body: "hooks.example.com" };
      await server(sdk.switchOffWebhookEndpoint, off);
      await assert.rejects(() => server(sdk.switchOffWebhookEndpoint, off), /WEBHOOK_NOT_FOUND/, "one notice only");
      assert.deepEqual(await endpointState(endpoint.id).then(({ status, offReason }) => [status, offReason]), ["OFF", "GONE"]);
      const [row] = await deliveriesOf(endpoint.id);
      assert.deepEqual([row.status, row.errorCode], ["FAILED", "ENDPOINT_OFF"]);
      const resend = { organizationId: f.orgA, id: row.id, actorUid: "owner-a" };
      await assert.rejects(() => server(sdk.resendWebhookDelivery, resend), /WEBHOOK_DELIVERY_NOT_RESENDABLE/);
      await server(sdk.setWebhookEndpointStatus, { organizationId: f.orgA, id: endpoint.id, actorUid: "owner-a", status: "ACTIVE", turnOn: true });
      await assert.rejects(() => server(sdk.resendWebhookDelivery, { ...resend, actorUid: "agent-a" }), /INTEGRATIONS_FORBIDDEN/);
      await server(sdk.resendWebhookDelivery, resend);
      assert.deepEqual((await deliveriesOf(endpoint.id)).map(item => [item.status, item.attempts]), [["PENDING", 0]]);
    });

    it("an app can remove only what it added, and revoking its key switches its addresses off for good", async () => {
      const [first, second] = [await createKey(), await createKey()];
      const endpoint = await createEndpoint({ apiKeyId: first.id }), kept = await createEndpoint({ apiKeyId: first.id }), scope = { organizationId: f.orgA, actorUid: "owner-a" };
      await assert.rejects(() => server(sdk.deleteWebhookEndpoint, { ...scope, id: endpoint.id, apiKeyId: second.id }), /WEBHOOK_NOT_FOUND/);
      await emit(f.orgA, "lead.created", f.leadA); await queue();
      await server(sdk.deleteWebhookEndpoint, { ...scope, id: endpoint.id, apiKeyId: first.id });
      assert.deepEqual([await endpointState(endpoint.id), await deliveriesOf(endpoint.id)], [null, []], "its history goes too");
      await server(sdk.revokeApiKey, { ...scope, id: first.id });
      assert.equal((await endpointState(kept.id)).offReason, "KEY_REVOKED");
      await assert.rejects(() => server(sdk.setWebhookEndpointStatus, { ...scope, id: kept.id, status: "ACTIVE", turnOn: true }), /WEBHOOK_NOT_FOUND/);
      await assert.rejects(() => createEndpoint({ apiKeyId: first.id }), /API_KEY_UNAVAILABLE/);
      await assert.rejects(() => server(sdk.revokeApiKey, { ...scope, id: first.id }), /API_KEY_NOT_FOUND/, "once");
    });

    it("old history is removed and recent history kept", async () => {
      const count = async () => (await admin("query { webhookDeliveries(limit: 1000) {id} apiIdempotencyKeys(limit: 1000) {id} }"));
      const start = await count();
      assert.ok(start.webhookDeliveries.length && start.apiIdempotencyKeys.length);
      await server(sdk.purgeIntegrationHistory, { deliveriesBefore: later(-60_000 * 60), requestsBefore: later(-60_000 * 60) });
      assert.deepEqual(await count(), start);
      await server(sdk.purgeIntegrationHistory, { deliveriesBefore: later(60_000), requestsBefore: later(60_000) });
      assert.deepEqual(await count(), { webhookDeliveries: [], apiIdempotencyKeys: [] });
    });

    it("a company has at most 20 keys that are not revoked, and 50 addresses that are on", async () => {
      const mine = { organizationId: f.orgB, actorUid: "owner-b" };
      const keys = [];
      for (let index = 0; index < 20; index += 1) keys.push(await createKey(mine));
      await assert.rejects(() => createKey(mine), /API_KEY_LIMIT/);
      await server(sdk.revokeApiKey, { ...mine, id: keys[0].id });
      assert.ok(await createKey(mine));
      const on = (await server(sdk.integrationsOverview, mine)).webhooks.filter(row => row.status === "ACTIVE").length;
      for (let index = on; index < 50; index += 1) await createEndpoint(mine);
      await assert.rejects(() => createEndpoint(mine), /WEBHOOK_LIMIT/);
    });
  });
}
