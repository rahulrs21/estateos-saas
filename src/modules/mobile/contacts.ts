import { z } from "zod";

import type { ContactRecord, ContactsPageData } from "../contacts/types";
import { COMPANY_ROLES } from "./api";

/**
 * The contact shapes the mobile app reads (GET /api/mobile/contacts and /api/mobile/contacts/[id]).
 * Built from the web's own contact views, so who sees which contact is decided by the same
 * database rules: owners and admins see every contact; other members see the contacts of leads
 * assigned to them, and contacts they added that have no lead yet. Read-only on the phone: adding
 * and editing contacts stays on the web, for owners and admins.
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
