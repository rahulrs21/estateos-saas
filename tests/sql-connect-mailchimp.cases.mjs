import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// Phase 8D: marketing consent and the Mailchimp connection (docs/INTEGRATIONS_PLAN.md#8d-mailchimp). Synthetic data only.
const uuid = value => String(value).replaceAll("-", "").toLowerCase();
const ago = minutes => new Date(Date.now() - minutes * 60_000).toISOString();
const later = minutes => ago(-minutes);

export function registerMailchimpCases({ sdk, forbidden, dc }) {
  describe("Phase 8D Mailchimp", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const admin = async (query, variables = {}) => (await dc.executeGraphql(query, { variables })).data;
    const a = { organizationId: f.orgA }, b = { organizationId: f.orgB };
    const newContact = async (organizationId = f.orgA, email = `mc-${randomUUID().slice(0, 8)}@example.test`) => {
      const id = randomUUID();
      await admin("mutation ($o: UUID!, $id: UUID!, $e: String!, $by: String!) { contact_insert(data: {organizationId: $o, id: $id, fullName: \"Mail Person\", email: $e, normalizedEmail: $e, createdByUid: $by}) }", { o: organizationId, id, e: email, by: organizationId === f.orgA ? "owner-a" : "owner-b" });
      return { id, email };
    };
    const consent = (person, given = true, changes = {}) => server(sdk.setContactMarketingConsent, { ...a, contactId: person.id, actorUid: "owner-a", given, email: person.email, note: given ? "Signed the form" : null, ...changes });
    const read = async (person, organizationId = f.orgA) => (await server(sdk.contactMarketing, { organizationId, contactId: person.id })).contact;
    const audits = async person => (await admin("query ($o: UUID!, $id: UUID!) { auditLogs(where: {organizationId: {eq: $o}, targetId: {eq: $id}, action: {eq: CONTACT_MARKETING_CONSENT_CHANGED}}, orderBy: [{createdAt: ASC}]) {actorUid metadata} }", { o: f.orgA, id: person.id })).auditLogs;
    const connect = (scope = a, changes = {}) => server(sdk.saveMailchimpConnection, { ...scope, actorUid: scope === a ? "owner-a" : "owner-b", accountId: "acc-1", accountName: "Agency", dataCenter: "us21", tokenCiphertext: "sealed-token", tokenKeyId: "k1", sameAccount: false, ...changes });
    const choose = (scope = a, changes = {}) => server(sdk.chooseMailchimpAudience, { ...scope, actorUid: scope === a ? "owner-a" : "owner-b", accountId: "acc-1", audienceId: "aud1", audienceName: "Buyers", webhookId: null, webhookKeyHash: null, webhookSecretCiphertext: null, webhookSecretKeyId: null, ...changes });
    const due = async (scope = a) => (await server(sdk.dueMailchimpContacts, { ...scope, limit: 200 })).contacts;
    const dueFor = async person => (await due()).find(row => uuid(row.id) === uuid(person.id));
    const save = (person, row, changes = {}) => server(sdk.saveMailchimpMember, { ...a, audienceId: "aud1", contactId: person.id, email: person.email, state: "SUBSCRIBED", stateAt: ago(1), tags: ["Status: New"], checkedAt: row.changed_at, syncedAt: ago(1), errorCode: null, errorDetail: null, nextAttemptAt: null, ...changes });
    const memberOf = async person => (await server(sdk.contactMarketing, { ...a, contactId: person.id })).member;

    before(async () => { await connect(); await choose(); });

    it("members can never call these operations themselves", async () => {
      const person = await newContact();
      await forbidden(sdk.setContactMarketingConsent, "owner-a", { ...a, contactId: person.id, actorUid: "owner-a", given: true, email: person.email, note: "x" });
      await forbidden(sdk.contactMarketing, "owner-a", { ...a, contactId: person.id });
      await forbidden(sdk.mailchimpCredentials, "owner-a", a);
      await forbidden(sdk.dueMailchimpContacts, "owner-a", { ...a, limit: 1 });
      await forbidden(sdk.withdrawConsentFromMailchimp, "owner-a", { ...a, email: person.email, at: later(1) });
    });

    it("consent is unknown until recorded, and is stored with who, when, how and the address", async () => {
      const person = await newContact();
      assert.equal((await read(person)).marketingConsent, null);
      await consent(person);
      const row = await read(person);
      assert.deepEqual([row.marketingConsent, row.marketingConsentEmail, row.marketingConsentSource, row.marketingConsentNote, Boolean(row.marketingConsentAt), Boolean(row.marketingConsentBy)], ["GIVEN", person.email, "MEMBER", "Signed the form", true, true]);
      await consent(person, false);
      assert.equal((await read(person)).marketingConsent, "WITHDRAWN");
      assert.deepEqual((await audits(person)).map(row => row.metadata.change), ["GIVEN", "WITHDRAWN"]);
    });

    it("only an active owner or administrator of the contact's company can change consent, for the address they saw", async () => {
      const person = await newContact(), other = await newContact(f.orgB);
      for (const actorUid of ["agent-a", "owner-b", "nobody"]) await assert.rejects(() => consent(person, true, { actorUid }), /MARKETING_CONSENT_FORBIDDEN/, actorUid);
      await assert.rejects(() => consent(other), /MARKETING_CONTACT_NOT_FOUND/);
      await assert.rejects(() => consent(person, true, { email: "old@example.test" }), /MARKETING_EMAIL_CHANGED/);
      assert.deepEqual([(await read(person)).marketingConsent, (await read(other, f.orgB)).marketingConsent, (await audits(person)).length], [null, null, 0]);
      await consent(person, true, { actorUid: "admin-a" });
    });

    it("stopping covers every contact of the company with the address, and no other company", async () => {
      const first = await newContact(), second = await newContact(f.orgA, first.email), elsewhere = await newContact(f.orgB, first.email);
      await consent(first); await consent(second);
      await server(sdk.setContactMarketingConsent, { ...b, contactId: elsewhere.id, actorUid: "owner-b", given: true, email: first.email, note: "Signed" });
      await consent(first, false);
      assert.deepEqual([(await read(first)).marketingConsent, (await read(second)).marketingConsent, (await read(elsewhere, f.orgB)).marketingConsent], ["WITHDRAWN", "WITHDRAWN", "GIVEN"]);
    });

    it("only people who agreed for their current address are due, once per change", async () => {
      const person = await newContact(), silent = await newContact();
      await consent(person);
      const row = await dueFor(person);
      assert.deepEqual([row.agreed, row.sent_email, row.full_name], [true, null, "Mail Person"]);
      assert.equal(await dueFor(silent), undefined);
      assert.ok(!(await due(b)).some(item => uuid(item.id) === uuid(person.id)), "company B never sees it");
      await save(person, row);
      assert.equal(await dueFor(person), undefined);
      await admin("mutation ($o: UUID!, $id: UUID!) { contact_update(key: {organizationId: $o, id: $id}, data: {email: \"changed@example.test\", normalizedEmail: \"changed@example.test\", updatedAt_expr: \"request.time\"}) }", { o: f.orgA, id: person.id });
      const changed = await dueFor(person);
      assert.deepEqual([changed.agreed, changed.sent_email], [false, person.email], "the consent was for the old address");
    });

    it("a lead's change makes its contact due, with tags from leads that are not archived", async () => {
      const person = await newContact(), leadId = randomUUID();
      await consent(person);
      await save(person, await dueFor(person));
      await admin("mutation ($o: UUID!, $id: UUID!, $c: UUID!) { lead_insert(data: {organizationId: $o, id: $id, contactId: $c, fullName: \"Mail Person\", source: \"Walk in\", status: QUALIFIED, createdByUid: \"owner-a\", updatedByUid: \"owner-a\"}) }", { o: f.orgA, id: leadId, c: person.id });
      const row = await dueFor(person);
      assert.deepEqual([row.statuses, row.sources, row.sent_tags], [["QUALIFIED"], ["Walk in"], ["Status: New"]]);
      await admin("mutation ($o: UUID!, $id: UUID!) { lead_update(key: {organizationId: $o, id: $id}, data: {archivedAt_expr: \"request.time\", updatedAt_expr: \"request.time\"}) }", { o: f.orgA, id: leadId });
      assert.equal((await dueFor(person)).statuses, null);
    });

    it("a refused contact waits until its next attempt or its next change", async () => {
      const person = await newContact();
      await consent(person);
      const row = await dueFor(person);
      await save(person, row, { errorCode: "400_INVALID_RESOURCE", errorDetail: "looks fake", nextAttemptAt: later(60) });
      assert.equal(await dueFor(person), undefined);
      const view = await server(sdk.mailchimpOverview, { ...a, actorUid: "owner-a" });
      assert.ok(view.problems.some(item => uuid(item.contactId) === uuid(person.id)) && view.counts.failed >= 1);
      await save(person, row, { errorCode: "400_INVALID_RESOURCE", nextAttemptAt: ago(1) });
      assert.ok(await dueFor(person));
    });

    it("an unsubscribe at Mailchimp ends older consents only, is audited, and stays in the company", async () => {
      const person = await newContact(), elsewhere = await newContact(f.orgB, person.email);
      await consent(person);
      await server(sdk.setContactMarketingConsent, { ...b, contactId: elsewhere.id, actorUid: "owner-b", given: true, email: person.email, note: "Signed" });
      await server(sdk.withdrawConsentFromMailchimp, { ...a, email: person.email, at: ago(60) });
      assert.equal((await read(person)).marketingConsent, "GIVEN", "agreed after that moment");
      for (let turn = 0; turn < 2; turn++) await server(sdk.withdrawConsentFromMailchimp, { ...a, email: person.email, at: later(1) });
      const row = await read(person);
      assert.deepEqual([row.marketingConsent, row.marketingConsentSource, row.marketingConsentBy], ["WITHDRAWN", "MAILCHIMP", null]);
      assert.deepEqual((await audits(person)).map(item => item.metadata.source), ["MEMBER", "MAILCHIMP"], "repeating it adds nothing");
      assert.equal((await read(elsewhere, f.orgB)).marketingConsent, "GIVEN");
    });

    it("only an active owner or administrator connects, chooses and disconnects, and nobody sees the token", async () => {
      for (const actorUid of ["agent-a", "owner-b", "nobody"]) {
        await assert.rejects(() => connect(a, { actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
        await assert.rejects(() => choose(a, { actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
        await assert.rejects(() => server(sdk.disconnectMailchimp, { ...a, actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
        await assert.rejects(() => server(sdk.mailchimpOverview, { ...a, actorUid }), /INTEGRATIONS_FORBIDDEN/, actorUid);
      }
      const seen = JSON.stringify([await server(sdk.mailchimpOverview, { ...a, actorUid: "owner-a" }), await server(sdk.integrationsOverview, { ...a, actorUid: "owner-a" })]);
      assert.ok(!seen.includes("sealed-token"));
      assert.equal((await server(sdk.mailchimpOverview, { ...b, actorUid: "owner-b" })).connection, null);
      await assert.rejects(() => choose(b), /MAILCHIMP_NOT_CONNECTED/);
      await assert.rejects(() => choose(a, { accountId: "acc-2" }), /MAILCHIMP_NOT_CONNECTED/);
    });

    it("one worker at a time holds a company, and a result for another audience is refused", async () => {
      const claim = () => server(sdk.claimMailchimpSync, { ...a, now: new Date().toISOString(), leaseUntil: later(3) }).then(data => data.claimed);
      const active = async () => (await server(sdk.activeMailchimpConnections, { now: new Date().toISOString(), limit: 50 })).connections.length;
      assert.equal(await active(), 1);
      assert.ok(await claim());
      assert.deepEqual([await claim(), await active()], [null, 0]);
      await server(sdk.releaseMailchimpSync, { ...a, synced: true, errorCode: null });
      assert.ok(await claim());
      await server(sdk.releaseMailchimpSync, { ...a, synced: false, errorCode: "TIMEOUT" });
      const person = await newContact();
      await consent(person);
      const row = await dueFor(person);
      await assert.rejects(() => save(person, row, { audienceId: "aud9" }), /MAILCHIMP_NOT_CONNECTED/);
      await assert.rejects(() => save(person, row, { organizationId: f.orgB }), /MAILCHIMP_NOT_CONNECTED/);
    });

    it("a message finds its company by its address alone, and the same address is never used twice", async () => {
      const webhookKeyHash = "f".repeat(64);
      await choose(a, { webhookId: "wh1", webhookKeyHash, webhookSecretCiphertext: "sealed", webhookSecretKeyId: "k1" });
      const { connection } = await server(sdk.mailchimpConnectionByWebhook, { webhookKeyHash });
      assert.deepEqual([uuid(connection.organizationId), connection.audienceId], [uuid(f.orgA), "aud1"]);
      assert.equal((await server(sdk.mailchimpConnectionByWebhook, { webhookKeyHash: "0".repeat(64) })).connection, null);
      await connect(b);
      await assert.rejects(() => choose(b, { webhookId: "wh2", webhookKeyHash, webhookSecretCiphertext: "sealed", webhookSecretKeyId: "k1" }));
      await server(sdk.disconnectMailchimp, { ...b, actorUid: "owner-b" });
    });

    it("stopping tells the administrators once, and signing in again to the same account keeps the audience", async () => {
      const stop = () => server(sdk.stopMailchimpSync, { ...a, status: "NEEDS_RECONNECT", errorCode: "401_API_KEY_INVALID", title: "Mailchimp stopped (test)", body: "Connect it again." });
      await stop();
      await assert.rejects(stop, /MAILCHIMP_NOT_CONNECTED/);
      const { inAppNotifications } = await admin("query ($o: UUID!) { inAppNotifications(where: {organizationId: {eq: $o}, title: {eq: \"Mailchimp stopped (test)\"}}) {audience} }", { o: f.orgA });
      assert.deepEqual(inAppNotifications, [{ audience: "ADMIN" }]);
      await assert.rejects(() => connect(a), /MAILCHIMP_CHANGED_MEANWHILE/, "the caller did not know it is the same account");
      await connect(a, { sameAccount: true, tokenCiphertext: "sealed-again" });
      const { connection } = await server(sdk.mailchimpCredentials, a);
      assert.deepEqual([connection.status, connection.audienceId, connection.tokenCiphertext], ["ACTIVE", "aud1", "sealed-again"]);
    });

    it("another audience starts over, and disconnecting removes the token but keeps consents", async () => {
      const person = await newContact();
      await consent(person);
      await save(person, await dueFor(person));
      assert.ok(await memberOf(person));
      await choose(a, { audienceId: "aud2", audienceName: "Tenants" });
      assert.equal(await memberOf(person), null);
      assert.ok(await dueFor(person), "sent to the new audience");
      await server(sdk.disconnectMailchimp, { ...a, actorUid: "owner-a" });
      assert.equal((await server(sdk.mailchimpCredentials, a)).connection, null);
      assert.equal((await read(person)).marketingConsent, "GIVEN");
      await assert.rejects(() => server(sdk.disconnectMailchimp, { ...a, actorUid: "owner-a" }), /MAILCHIMP_NOT_CONNECTED/);
    });
  });
}
