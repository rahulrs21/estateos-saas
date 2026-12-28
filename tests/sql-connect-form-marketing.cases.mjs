import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { fixture as f } from "./fixtures/sql-connect-fixtures.mjs";

// The optional marketing box on website forms (docs/LEAD_CAPTURE.md#marketing-consent). Synthetic data only.
const uuid = value => String(value).replaceAll("-", "").toLowerCase();
const digest = value => createHash("sha256").update(value).digest("hex");
const TEXT = "Send me property news from this agency by email.";
const CONSENT = "I agree that this agency may contact me about my enquiry.", POLICY = "https://agency.example/privacy";
const fields = [{ key: "FULL_NAME", label: "Full name", enabled: true, required: true }, { key: "EMAIL", label: "Email", enabled: true, required: false }];

export function registerFormMarketingCases({ sdk, run, forbidden, dc }) {
  describe("Marketing consent on website forms", { concurrency: false }, () => {
    const server = async (operation, variables) => (await operation(dc, variables)).data;
    const admin = async (query, variables = {}) => (await dc.executeGraphql(query, { variables })).data;
    const formInput = changes => ({ organizationId: f.orgA, name: `Marketing form ${randomUUID().slice(0, 8)}`, status: "ACTIVE", branchId: null, projectId: null, fields, consentText: CONSENT, privacyPolicyUrl: POLICY, successMessage: "Thank you.", ...changes });
    const newForm = async (changes = {}, uid = "owner-a") => {
      const publicId = randomBytes(32).toString("base64url");
      const created = await run(sdk.createLeadCaptureForm, uid, { ...formInput(changes), publicId, sourceName: `Website - marketing - ${publicId.slice(0, 8)}` });
      return { id: created.form.id, publicId, organizationId: changes.organizationId ?? f.orgA };
    };
    const newEmail = () => `form-${randomUUID().slice(0, 8)}@example.test`;
    const newContact = async (email, organizationId = f.orgA) => {
      const id = randomUUID();
      await admin("mutation ($o: UUID!, $id: UUID!, $e: String!, $by: String!) { contact_insert(data: {organizationId: $o, id: $id, fullName: \"Known Person\", email: $e, normalizedEmail: $e, createdByUid: $by}) }", { o: organizationId, id, e: email, by: organizationId === f.orgA ? "owner-a" : "owner-b" });
      return id;
    };
    /** One enquiry as the server sends it; returns the lead's contact. */
    const enquire = async (form, email, { ticked = true, contactId = null, ...changes } = {}) => {
      const { lead } = await server(sdk.submitWebsiteLeadCapture, {
        organizationId: form.organizationId, formId: form.id, publicId: form.publicId, idempotencyKeyHash: digest(randomUUID()), fullName: "Form Visitor", email, normalizedEmail: email, contactId, hasExistingContact: Boolean(contactId),
        currency: "AED", utmTerm: "", consentTextSnapshot: CONSENT, privacyPolicyUrlSnapshot: POLICY, hasAutoAssignment: false, hasDistributionAttempt: false, ...(ticked ? { marketingText: TEXT } : {}), ...changes,
      });
      return (await admin("query ($o: UUID!, $id: UUID!) { lead(key: {organizationId: $o, id: $id}) {contactId} }", { o: form.organizationId, id: lead.id })).lead.contactId;
    };
    const apply = () => server(sdk.applyFormMarketingConsents, { limit: 200 });
    const read = (contactId, organizationId = f.orgA) => server(sdk.contactMarketing, { organizationId, contactId });
    const consentOf = async (contactId, organizationId) => (await read(contactId, organizationId)).contact.marketingConsent;
    const record = (contactId, email, given) => server(sdk.setContactMarketingConsent, { organizationId: f.orgA, contactId, actorUid: "owner-a", given, email, note: "By phone" });
    const audits = async contactId => (await admin("query ($id: UUID!) { auditLogs(where: {targetId: {eq: $id}, action: {eq: CONTACT_MARKETING_CONSENT_CHANGED}}, orderBy: [{createdAt: ASC}]) {organizationId actorUid metadata} }", { id: contactId })).auditLogs;

    it("only owners and administrators set the wording, a form does not ask by default, and members cannot apply ticks", async () => {
      await forbidden(sdk.createLeadCaptureForm, "agent-a", { ...formInput({ marketingText: TEXT }), publicId: randomBytes(32).toString("base64url"), sourceName: `Website - agent ${randomUUID()}` });
      await forbidden(sdk.createLeadCaptureForm, "owner-a", { ...formInput({ marketingText: "short" }), publicId: randomBytes(32).toString("base64url"), sourceName: `Website - short ${randomUUID()}` });
      const form = await newForm();
      const shown = async () => (await server(sdk.resolveWebsiteLeadCaptureForm, { publicId: form.publicId })).form.marketingText;
      assert.equal(await shown(), null);
      await forbidden(sdk.updateLeadCaptureForm, "agent-a", { ...formInput({ marketingText: TEXT }), formId: form.id });
      await run(sdk.updateLeadCaptureForm, "owner-a", { ...formInput({ marketingText: TEXT }), formId: form.id });
      assert.equal(await shown(), TEXT);
      await run(sdk.updateLeadCaptureForm, "owner-a", { ...formInput({ marketingText: null }), formId: form.id });
      assert.equal(await shown(), null);
      await forbidden(sdk.applyFormMarketingConsents, "owner-a", { limit: 1 });
    });

    it("a tick gives consent with the wording, the time, the form and the address; without a tick nothing is recorded", async () => {
      const form = await newForm({ marketingText: TEXT }), email = newEmail();
      const ticked = await enquire(form, email), silent = await enquire(form, newEmail(), { ticked: false });
      await apply();
      const { contact, formTicks } = await read(ticked);
      assert.deepEqual([contact.marketingConsent, contact.marketingConsentEmail, contact.marketingConsentSource, contact.marketingConsentNote, contact.marketingConsentBy], ["GIVEN", email, "FORM", TEXT, null]);
      assert.equal(contact.marketingConsentAt, formTicks[0].submittedAt);
      assert.deepEqual([formTicks[0].marketingEmail, formTicks[0].marketingPendingSince], [email, null]);
      const [entry, ...more] = await audits(ticked);
      assert.equal(more.length, 0);
      assert.deepEqual([uuid(entry.organizationId), entry.metadata.change, entry.metadata.source, uuid(entry.metadata.formId), entry.metadata.note], [uuid(f.orgA), "GIVEN", "FORM", uuid(form.id), TEXT]);
      assert.deepEqual([await consentOf(silent), (await read(silent)).formTicks.length, (await audits(silent)).length], [null, 0, 0]);
      await apply();
      assert.equal((await audits(ticked)).length, 1, "a tick is applied once");
    });

    it("the wording must be the form's own, and a tick needs an email address", async () => {
      const asks = await newForm({ marketingText: TEXT }), silent = await newForm();
      await assert.rejects(() => enquire(asks, newEmail(), { marketingText: "Send me anything you like, always." }), /FORM_UNAVAILABLE/);
      await assert.rejects(() => enquire(silent, newEmail()), /FORM_UNAVAILABLE/, "a form that does not ask");
      await assert.rejects(() => enquire(asks, null, { phone: "+971501112233", normalizedPhone: "+971501112233" }), /FORM_UNAVAILABLE/);
    });

    it("a known contact can agree through a form, an unticked box withdraws nothing, and earlier evidence stays", async () => {
      const form = await newForm({ marketingText: TEXT });
      const email = newEmail(), known = await newContact(email);
      await enquire(form, email, { contactId: known });
      await apply();
      assert.equal(await consentOf(known), "GIVEN");
      await enquire(form, email, { contactId: known, ticked: false });
      await apply();
      assert.equal(await consentOf(known), "GIVEN");
      const other = newEmail(), byPhone = await newContact(other);
      await record(byPhone, other, true);
      await enquire(form, other, { contactId: byPhone });
      await apply();
      const { contact } = await read(byPhone);
      assert.deepEqual([contact.marketingConsentSource, contact.marketingConsentNote, (await audits(byPhone)).length], ["MEMBER", "By phone", 1]);
    });

    it("a tick never undoes a withdrawal, not through a new contact with the same address either", async () => {
      const form = await newForm({ marketingText: TEXT });
      const email = newEmail(), stopped = await newContact(email);
      await record(stopped, email, false);
      await enquire(form, email, { contactId: stopped });
      const second = await enquire(form, email);
      await apply();
      assert.deepEqual([await consentOf(stopped), await consentOf(second)], ["WITHDRAWN", null]);
      const { formTicks } = await read(second);
      assert.deepEqual([formTicks.length, formTicks[0].marketingPendingSince], [1, null], "the team can see the tick, and it is not tried again");
      await record(second, email, true);
      assert.equal(await consentOf(second), "GIVEN", "a member can record it after asking the person");
    });

    it("a withdrawal between the tick and the worker wins", async () => {
      const form = await newForm({ marketingText: TEXT }), email = newEmail();
      const contactId = await enquire(form, email);
      await record(contactId, email, false);
      await apply();
      assert.equal(await consentOf(contactId), "WITHDRAWN");
    });

    it("a tick covers only the address it was given for", async () => {
      const form = await newForm({ marketingText: TEXT }), old = newEmail(), known = await newContact(old);
      const phone = `+97150${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
      await admin("mutation ($o: UUID!, $id: UUID!, $p: String!) { contact_update(key: {organizationId: $o, id: $id}, data: {phone: $p, normalizedPhone: $p}) }", { o: f.orgA, id: known, p: phone });
      await enquire(form, newEmail(), { contactId: known, phone, normalizedPhone: phone });
      await apply();
      assert.equal(await consentOf(known), null, "matched by phone, but another address was entered");
      await record(known, old, true);
      const next = newEmail();
      await admin("mutation ($o: UUID!, $id: UUID!, $e: String!) { contact_update(key: {organizationId: $o, id: $id}, data: {email: $e, normalizedEmail: $e}) }", { o: f.orgA, id: known, e: next });
      await enquire(form, next, { contactId: known });
      await apply();
      const { contact } = await read(known);
      assert.deepEqual([contact.marketingConsentEmail, contact.marketingConsentSource], [next, "FORM"]);
    });

    it("the same person in another company is untouched, whichever company said stop", async () => {
      const email = newEmail(), theirs = await newContact(email, f.orgB);
      const ours = await enquire(await newForm({ marketingText: TEXT }), email);
      await apply();
      assert.deepEqual([await consentOf(ours), await consentOf(theirs, f.orgB), (await audits(theirs)).length], ["GIVEN", null, 0]);
      assert.equal((await read(ours, f.orgB)).contact, null);
      await server(sdk.setContactMarketingConsent, { organizationId: f.orgB, contactId: theirs, actorUid: "owner-b", given: false, email, note: null });
      assert.equal(await consentOf(ours), "GIVEN");
    });
  });
}
