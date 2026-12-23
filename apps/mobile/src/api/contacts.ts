import {
  contactLeadSearch,
  mobileContactDetailSchema,
  mobileContactListSchema,
  mobileLeadListSchema,
  type MobileContact,
  type MobileContactList,
  type MobileLeadSummary,
} from "@estateos/shared/mobile";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { useIdentity, useSession } from "@/auth/session";

import { inCompany, isLeadId, leadListPath, NO_LEAD_FILTERS, queryString } from "./leads";

/*
 * Contacts in the active company, read-only (GET /api/mobile/contacts...). Who sees which contact is
 * decided on the server by the web's rules. Keys start with the company ID, so switching company
 * drops them: [companyId, "contacts", ...].
 */

export const contactKeys = {
  all: (companyId: string) => [companyId, "contacts"] as const,
  list: (companyId: string, search: string) => [companyId, "contacts", "list", search] as const,
  detail: (companyId: string, contactId: string) => [companyId, "contacts", "detail", contactId] as const,
  leads: (companyId: string, contactId: string) => [companyId, "contacts", "leads", contactId] as const,
};

export const contactListPath = (search: string, page: number) => `/api/mobile/contacts?${queryString({ search: search.trim(), page })}`;

export const isContactId = isLeadId;

export function useContacts(companyId: string, search: string, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: contactKeys.list(companyId, search.trim()),
    enabled,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      inCompany(await api.request(contactListPath(search, pageParam), { schema: mobileContactListSchema, signal }), companyId, queryClient, uid),
    getNextPageParam: (last: MobileContactList) => (last.hasNext ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useContact(companyId: string, contactId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: contactKeys.detail(companyId, contactId),
    enabled: isContactId(contactId),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(`/api/mobile/contacts/${contactId}`, { schema: mobileContactDetailSchema, signal }), companyId, queryClient, uid),
  });
}

/** Two ids name the same record whether or not they carry dashes. */
const sameId = (a: string | null, b: string) => a !== null && a.replace(/-/g, "").toLowerCase() === b.replace(/-/g, "").toLowerCase();

/** Of the leads a search found, the ones that really belong to this contact. */
export function leadsOfContact(leads: readonly MobileLeadSummary[], contactId: string): MobileLeadSummary[] {
  return leads.filter(lead => sameId(lead.contactId, contactId));
}

/**
 * The contact's leads the member may see: a lead search by the contact's email, phone or name
 * (the lead list has no contact filter), kept to the leads whose contact is this one.
 */
export function useContactLeads(companyId: string, contact: MobileContact | undefined) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: contactKeys.leads(companyId, contact?.id ?? ""),
    enabled: Boolean(contact),
    queryFn: async ({ signal }) => {
      const found = inCompany(
        await api.request(leadListPath({ ...NO_LEAD_FILTERS, search: contactLeadSearch(contact!) }, 1, 50), { schema: mobileLeadListSchema, signal }),
        companyId, queryClient, uid,
      );
      return leadsOfContact(found.leads, contact!.id);
    },
  });
}
