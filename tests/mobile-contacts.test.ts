import assert from "node:assert/strict";
import { test } from "node:test";
import type { ContactRecord, ContactsPageData } from "../src/modules/contacts/types";
import { canEditContacts, contactFormRequest, contactLeadSearch, initialContactValues, mobileContactDetailSchema, mobileContactListSchema, toMobileContactDetail, toMobileContactList } from "../src/modules/mobile/contacts";

const company = "11111111-1111-4111-8111-111111111111";
const contact: ContactRecord = {
  id: "77777777-7777-4777-8777-777777777777", organizationId: company, fullName: "  Omar Haddad ", email: "omar@example.test",
  phone: "+971500000000", alternatePhone: "  ", nationality: "Jordan", preferredLanguage: "ar", notes: "Prefers WhatsApp",
  createdAt: "2026-12-01T06:00:00.000Z", updatedAt: "2026-12-02T06:00:00.000Z",
};
const page: ContactsPageData = {
  organization: { id: company, name: "Demo Realty" }, role: "AGENT", contacts: [contact],
  search: "omar", page: 2, pageSize: 25, total: 31, hasNext: false,
};

test("GET /api/mobile/contacts carries one page and the member's role, and matches the app's schema", () => {
  const list = mobileContactListSchema.parse(toMobileContactList(page));
  assert.equal(list.companyId, company);
  assert.equal(list.role, "AGENT");
  assert.deepEqual([list.total, list.page, list.hasNext], [31, 2, false]);
  assert.deepEqual(list.contacts[0], {
    id: contact.id, name: "Omar Haddad", email: "omar@example.test", phone: "+971500000000", alternatePhone: null,
    nationality: "Jordan", language: "ar", notes: "Prefers WhatsApp", createdAt: contact.createdAt, updatedAt: contact.updatedAt,
  });
});

test("GET /api/mobile/contacts/[id] carries one contact; a blank name still shows as something", () => {
  const detail = mobileContactDetailSchema.parse(toMobileContactDetail({ organization: page.organization, role: "OWNER", contact: { ...contact, fullName: "   " } }));
  assert.equal(detail.role, "OWNER");
  assert.equal(detail.contact.name, "Unnamed contact");
});

test("a contact's leads are looked up by its most specific detail: email, then phone, then name", () => {
  assert.equal(contactLeadSearch({ email: "omar@example.test", phone: "+971500000000", name: "Omar" }), "omar@example.test");
  assert.equal(contactLeadSearch({ email: null, phone: "+971500000000", name: "Omar" }), "+971500000000");
  assert.equal(contactLeadSearch({ email: null, phone: null, name: "Omar" }), "Omar");
});

test("only owners and administrators may add or edit contacts", () => {
  assert.deepEqual((["OWNER", "ADMIN", "MANAGER", "AGENT"] as const).filter(canEditContacts), ["OWNER", "ADMIN"]);
});

test("the contact form sends the web's fields: new ones to POST, changes to PATCH without the id in the body", () => {
  const values = { ...initialContactValues(null), fullName: " Omar Haddad ", email: "Omar@Example.TEST", phone: " " };
  const body = { fullName: "Omar Haddad", email: "Omar@example.test", phone: null, alternatePhone: null, nationality: null, preferredLanguage: "en", notes: null };
  assert.deepEqual(contactFormRequest(values, null), { ok: true, method: "POST", path: "/api/contacts", body });
  const { contact: opened } = toMobileContactDetail({ organization: page.organization, role: "OWNER", contact });
  assert.deepEqual(contactFormRequest(initialContactValues(opened), contact.id), {
    ok: true, method: "PATCH", path: `/api/contacts/${contact.id}`,
    body: { fullName: "Omar Haddad", email: "omar@example.test", phone: "+971500000000", alternatePhone: null, nationality: "Jordan", preferredLanguage: "ar", notes: "Prefers WhatsApp" },
  });
});

test("the contact form names each field it refuses", () => {
  const refused = contactFormRequest({ ...initialContactValues(null), fullName: "O", email: "nope", phone: "abc", language: "?" }, null);
  assert.ok(!refused.ok);
  assert.deepEqual(Object.keys(refused.fieldErrors).sort(), ["email", "fullName", "language", "phone"]);
});
