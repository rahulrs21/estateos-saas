import assert from "node:assert/strict";
import { test } from "node:test";
import type { LeadFormData, LeadRecord } from "../src/modules/leads/types";
import { createLeadSchema, updateLeadSchema } from "../src/modules/leads/validation";
import { initialLeadFormValues, leadFormRequest, mobileLeadFormSchema, toMobileLeadForm, type MobileLeadForm } from "../src/modules/mobile/lead-form";

const company = "11111111-1111-4111-8111-111111111111";
const me = "44444444-4444-4444-8444-444444444444";
const colleague = "88888888-8888-4888-8888-888888888888";
const manualSource = "99999999-9999-4999-8999-999999999999";
const leadId = "33333333-3333-4333-8333-333333333333";

const workspace = (role: "OWNER" | "AGENT", canManageAssignments: boolean): LeadFormData => ({
  organization: { id: company, name: "ProPixel" }, membership: { id: me, role }, canManageAssignments,
  branches: [{ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Marina" }],
  assignees: [{ id: colleague, email: "sam@example.test", role: "AGENT", userProfile: { uid: "uid-sam", displayName: "Sam Lee" } }],
  pipelines: [], campaigns: [{ key: "winter", label: "Winter launch" }],
  sources: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Website", sourceType: "WEBSITE" }, { id: manualSource, name: "Manual entry", sourceType: "MANUAL" }],
});

const existing: LeadRecord = {
  id: leadId, organizationId: company, fullName: "Omar Haddad", email: "omar@example.test", phone: "+971501234567", status: "QUALIFIED",
  source: "Old spreadsheet", sourceId: null, assignedMembershipId: colleague, budgetMin: 1000000, budgetMax: null, currency: "AED",
  transactionType: "RENT", priority: "HIGH", createdAt: "2026-12-01T06:00:00.000Z", updatedAt: "2026-12-01T06:00:00.000Z",
  contact: { id: "77777777-7777-4777-8777-777777777777", fullName: "Omar Haddad", preferredLanguage: "en", alternatePhone: "+971 4 000 0000", nationality: "Jordan", notes: "private" },
};

test("GET /api/mobile/lead-form matches the app's schema and keeps contact notes on the server", () => {
  const view = toMobileLeadForm({ ...workspace("OWNER", true), lead: existing });
  assert.deepEqual(mobileLeadFormSchema.parse(view), view);
  assert.equal(view.lead?.alternatePhone, "+971 4 000 0000");
  assert.deepEqual(view.assignees, [{ id: colleague, name: "Sam Lee" }]);
  assert.ok(!JSON.stringify(view).includes("private"));
});

test("a new lead starts like the web form: manual source, buy, normal priority, AED", () => {
  const values = initialLeadFormValues(toMobileLeadForm(workspace("OWNER", true)));
  assert.equal(values.sourceId, manualSource);
  assert.equal(values.transactionType, "BUY");
  assert.equal(values.priority, "NORMAL");
  assert.equal(values.currency, "AED");
  assert.equal(values.assignedMembershipId, "");
});

test("an agent's new lead is always their own, whatever the form holds", () => {
  const form = toMobileLeadForm(workspace("AGENT", false));
  const request = leadFormRequest({ ...initialLeadFormValues(form), fullName: "Walk-in buyer", assignedMembershipId: colleague }, form);
  assert.ok(request.ok);
  assert.equal(request.body.assignedMembershipId, me);
});

test("an owner creates a lead with the same body the server validates", () => {
  const form = toMobileLeadForm(workspace("OWNER", true));
  const followUp = new Date(Date.now() + 2 * 86400000).toISOString();
  const request = leadFormRequest({
    ...initialLeadFormValues(form), fullName: "  Lina Saeed ", phone: "050 123 4567", email: "Lina@Example.TEST", budgetMin: "1,200,000", budgetMax: "1500000",
    campaign: "Winter launch", initialNote: "Met at the open house", initialFollowUpAt: followUp, initialFollowUpNote: "Send brochure",
  }, form);
  assert.ok(request.ok);
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/api/leads");
  assert.equal(request.body.fullName, "Lina Saeed");
  assert.equal(request.body.budgetMin, 1200000);
  assert.equal(request.body.assignedMembershipId, null, "unassigned leaves it to the company's distribution rules");
  assert.equal(request.body.source, "Manual entry");
  assert.ok(createLeadSchema.safeParse(request.body).success, "the server accepts the body as sent");
});

test("editing sends the full record to PATCH, keeps the status and a text source, and never a campaign", () => {
  const form = toMobileLeadForm({ ...workspace("OWNER", true), lead: existing });
  const values = initialLeadFormValues(form);
  assert.equal(values.sourceId, "legacy");
  assert.equal(values.budgetMin, "1000000");
  const request = leadFormRequest({ ...values, campaign: "ignored", initialNote: "ignored" }, form);
  assert.ok(request.ok);
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, `/api/leads/${leadId}`);
  assert.equal(request.body.status, "QUALIFIED");
  assert.equal(request.body.source, "Old spreadsheet");
  assert.equal(request.body.assignedMembershipId, colleague);
  assert.ok(!("leadId" in request.body) && !("campaign" in request.body) && !("initialNote" in request.body));
  assert.ok(updateLeadSchema.safeParse({ ...request.body, leadId }).success, "the server accepts the body with the URL's lead ID");
});

test("mistakes are reported on their fields, in plain words", () => {
  const form: MobileLeadForm = toMobileLeadForm(workspace("OWNER", true));
  const request = leadFormRequest({ ...initialLeadFormValues(form), fullName: "A", email: "nope", phone: "call me", budgetMin: "abc", currency: "dirham" }, form);
  assert.ok(!request.ok);
  assert.equal(request.fieldErrors.fullName, "Enter at least two characters.");
  assert.equal(request.fieldErrors.email, "Enter a valid email address.");
  assert.match(request.fieldErrors.phone ?? "", /valid phone number/);
  assert.equal(request.fieldErrors.budgetMin, "Enter an amount of 0 or more.");
  assert.match(request.fieldErrors.currency ?? "", /three-letter/);

  const range = leadFormRequest({ ...initialLeadFormValues(form), fullName: "Range test", budgetMin: "200", budgetMax: "100" }, form);
  assert.ok(!range.ok);
  assert.equal(range.message, "Maximum budget must be at least the minimum budget.");
  assert.ok(range.fieldErrors.budgetMax);

  const past = leadFormRequest({ ...initialLeadFormValues(form), fullName: "Past follow-up", initialFollowUpAt: "2020-01-01T06:00:00.000Z" }, form);
  assert.ok(!past.ok);
  assert.equal(past.fieldErrors.initialFollowUpAt, "Choose a future time within one year.");
});

test("a lead created from a WhatsApp conversation is prefilled from it, linked to it, and takes no campaign", () => {
  const conversationId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const form = toMobileLeadForm({ ...workspace("OWNER", true), fromConversation: { id: conversationId, channel: "WHATSAPP", customerIdentity: "+971501234567", customerName: "Omar", adHeadline: "Marina villas" } });
  assert.deepEqual(mobileLeadFormSchema.parse(form), form);
  const values = initialLeadFormValues(form);
  assert.equal(values.fullName, "Omar");
  assert.equal(values.phone, "+971501234567");
  assert.equal(values.email, "");
  const request = leadFormRequest({ ...values, campaign: "Ignored" }, form);
  assert.ok(request.ok);
  assert.equal(request.body.fromConversationId, conversationId);
  assert.ok(!("campaign" in request.body));
  assert.ok(createLeadSchema.safeParse(request.body).success);
});

test("editing never carries a conversation, even if one was asked for", () => {
  const form = toMobileLeadForm({ ...workspace("OWNER", true), lead: existing, fromConversation: { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", channel: "EMAIL", customerIdentity: "x@example.test", customerName: null, adHeadline: null } });
  assert.equal(form.fromConversation, null);
});
