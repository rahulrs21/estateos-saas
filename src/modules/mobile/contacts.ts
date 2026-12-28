import { z } from "zod";

import type { ContactRecord, ContactsPageData } from "../contacts/types";
import { createContactSchema, updateContactSchema } from "../leads/crm-validation";
import { canonicalUuid } from "../organizations/server/identifiers";
import { COMPANY_ROLES, type CompanyRole } from "./api";

/**
 * The contact shapes the mobile app reads (GET /api/mobile/contacts and /api/mobile/contacts/[id]).
 * Built from the web's own contact views, so who sees which contact is decided by the same
 * database rules: owners and admins see every contact; other members see the contacts of leads
 * assigned to them, and contacts they added that have no lead yet. Owners and admins add and edit
 * contacts through the web's own endpoints (POST /api/contacts, PATCH /api/contacts/[id]).
 */

const id = z.string().min(1);
const text = z.string().nullable();

export const mobileContactSchema = z.object({
  id,
  name: z.string(),
  email: text,
  phone: text,
  alternatePhone: text,
  nationality: text,
  /** A language code ("en", "ar") as stored. */
  language: text,
  notes: text,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MobileContact = z.infer<typeof mobileContactSchema>;

export const mobileContactListSchema = z.object({
  companyId: id,
  role: z.enum(COMPANY_ROLES),
  contacts: z.array(mobileContactSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  hasNext: z.boolean(),
});
export type MobileContactList = z.infer<typeof mobileContactListSchema>;

export const mobileContactDetailSchema = z.object({
  companyId: id,
  role: z.enum(COMPANY_ROLES),
  contact: mobileContactSchema,
});
export type MobileContactDetail = z.infer<typeof mobileContactDetailSchema>;

const clean = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

function toMobileContact(contact: ContactRecord): MobileContact {
  return {
    id: contact.id,
    name: contact.fullName.trim() || "Unnamed contact",
    email: clean(contact.email),
    phone: clean(contact.phone),
    alternatePhone: clean(contact.alternatePhone),
    nationality: clean(contact.nationality),
    language: clean(contact.preferredLanguage),
    notes: clean(contact.notes),
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
  };
}

export function toMobileContactList(data: ContactsPageData): MobileContactList {
  return {
    companyId: data.organization.id,
    role: data.role,
    contacts: data.contacts.map(toMobileContact),
    total: data.total,
    page: data.page,
    hasNext: data.hasNext,
  };
}

export function toMobileContactDetail(data: { organization: ContactsPageData["organization"]; role: ContactsPageData["role"]; contact: ContactRecord }): MobileContactDetail {
  return { companyId: data.organization.id, role: data.role, contact: toMobileContact(data.contact) };
}

/** How the app searches for a contact's leads: the most specific detail it has (email, then phone, then name). */
export function contactLeadSearch(contact: Pick<MobileContact, "email" | "phone" | "name">): string {
  return contact.email ?? contact.phone ?? contact.name;
}

/** Who may add and edit contacts; the server decides again. */
export const canEditContacts = (role: CompanyRole) => role === "OWNER" || role === "ADMIN";

/** What the contact form holds while someone types. */
export interface ContactFormValues {
  fullName: string;
  phone: string;
  email: string;
  alternatePhone: string;
  nationality: string;
  language: string;
  notes: string;
}
export type ContactFormField = keyof ContactFormValues;

export const initialContactValues = (contact: MobileContact | null): ContactFormValues => ({
  fullName: contact?.name ?? "",
  phone: contact?.phone ?? "",
  email: contact?.email ?? "",
  alternatePhone: contact?.alternatePhone ?? "",
  nationality: contact?.nationality ?? "",
  language: contact?.language ?? "en",
  notes: contact?.notes ?? "",
});

const CONTACT_MESSAGES: Record<ContactFormField, string> = {
  fullName: "Enter at least two characters.",
  phone: "Enter a valid phone number, with the country code when known.",
  email: "Enter a valid email address.",
  alternatePhone: "Enter a valid phone number, with the country code when known.",
  nationality: "Use up to 80 characters.",
  language: "Choose a language.",
  notes: "Use up to 4,000 characters.",
};

export type ContactFormRequest =
  | { ok: true; method: "POST" | "PATCH"; path: string; body: Record<string, unknown> }
  | { ok: false; message: string; fieldErrors: Partial<Record<ContactFormField, string>> };

/** The request that saves the form, with the web form's fields and schemas. */
export function contactFormRequest(values: ContactFormValues, contactId: string | null): ContactFormRequest {
  const optional = (value: string) => value.trim() || null;
  const input = {
    fullName: values.fullName, phone: optional(values.phone), email: optional(values.email), alternatePhone: optional(values.alternatePhone),
    nationality: optional(values.nationality), preferredLanguage: values.language.trim() || "en", notes: optional(values.notes),
  };
  const parsed = contactId ? updateContactSchema.safeParse({ ...input, contactId }) : createContactSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<ContactFormField, string>> = {};
    for (const issue of parsed.error.issues) {
      const name = String(issue.path[0]);
      const field = (name === "preferredLanguage" ? "language" : name) as ContactFormField;
      if (field in CONTACT_MESSAGES) fieldErrors[field] ??= CONTACT_MESSAGES[field];
    }
    return { ok: false, message: "Check the highlighted fields and try again.", fieldErrors };
  }
  const body: Record<string, unknown> = { ...parsed.data };
  delete body.contactId;
  return contactId
    ? { ok: true, method: "PATCH", path: `/api/contacts/${canonicalUuid(contactId)}`, body }
    : { ok: true, method: "POST", path: "/api/contacts", body };
}

/** What saving a contact answers: the contact and anything worth a second look. */
export const savedContactSchema = z.object({
  contact: z.object({ id }).nullish(),
  possibleDuplicates: z.array(z.unknown()).optional(),
  warnings: z.array(z.string()).optional(),
});
