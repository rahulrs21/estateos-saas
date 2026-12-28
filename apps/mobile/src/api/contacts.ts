import {
  contactLeadSearch,
  mobileContactDetailSchema,
  mobileContactListSchema,
  mobileLeadListSchema,
  savedContactSchema,
  type ContactFormRequest,
  type MobileContact,
  type MobileContactList,
  type MobileLeadSummary,
} from "@estateos/shared/mobile";
import { canonicalUuid } from "@estateos/shared/leads";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useIdentity, useSession } from "@/auth/session";

import { SAVES } from "@/lib/haptics";

import { inCompany, isLeadId, leadKeys, leadListPath, NO_LEAD_FILTERS, queryString } from "./leads";

/*
 * Contacts in the active company (GET /api/mobile/contacts...), added and edited through the web's
 * own endpoints. Who sees and changes which contact is decided on the server by the web's rules. Keys start with the company ID, so switching company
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

export interface SavedContact { contactId: string | null; notice: string | null }

/** Adds a contact, or changes one. A changed contact also changes the customer details of its leads. */
export function useSaveContact(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: async (request: Extract<ContactFormRequest, { ok: true }>): Promise<SavedContact> => {
      const saved = await api.request(request.path, { method: request.method, body: request.body, schema: savedContactSchema, organizationId: companyId });
      const notices = [
        saved.possibleDuplicates?.length ? "Another contact has the same email or phone; review both records." : null,
        ...(saved.warnings ?? []),
      ].filter(Boolean);
      return { contactId: saved.contact ? canonicalUuid(saved.contact.id) : null, notice: notices.join(" ") || null };
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: contactKeys.all(companyId) }),
      queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) }),
    ]),
  });
}
