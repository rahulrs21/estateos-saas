import { DOCUMENT_REFUSED_CODE } from "@estateos/shared/deals";
import {
  dealPropertyChoicesSchema, mobileDealDetailSchema, mobileDealListSchema, mobileLeadDealsSchema, mobilePropertyDealsSchema, type DealListFilters, type MobileDealList,
} from "@estateos/shared/mobile";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { SAVES, savesWhen } from "@/lib/haptics";
import { downloadPrivateFile, forgetCacheCopy, type Paper } from "@/lib/private-files";

import { ApiError } from "./client";
import { inventoryKeys, isPropertyId } from "./inventory";
import { inCompany, isLeadId, leadKeys, queryString } from "./leads";

/*
 * Deals. Reading uses the phone's own addresses over the web's readers; every change goes to the
 * web's endpoints (/api/deals...), which check the member, the version and the rules. Keys start
 * with the company ID, so switching company drops them.
 */

export const dealKeys = {
  all: (companyId: string) => [companyId, "deals"] as const,
  list: (companyId: string, filters: DealListFilters) => [companyId, "deals", "list", filters] as const,
  detail: (companyId: string, dealId: string) => [companyId, "deals", "detail", dealId] as const,
  lead: (companyId: string, leadId: string) => [companyId, "deals", "lead", leadId] as const,
  property: (companyId: string, propertyId: string) => [companyId, "deals", "property", propertyId] as const,
  choices: (companyId: string, search: string) => [companyId, "deals", "choices", search] as const,
};

/** The server asks first when papers are missing; the member may go on anyway. */
export const papersMissing = (error: unknown): error is ApiError => error instanceof ApiError && error.code === DOCUMENT_REFUSED_CODE;
export const isDealId = isLeadId;

/** Reads in the active company only: an answer for another company is refused, not shown. */
function useCompanyRead(companyId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return async <T extends { companyId: string }>(path: string, schema: z.ZodType<T>, signal: AbortSignal) => inCompany(await api.request(path, { schema, signal }), companyId, queryClient, uid);
}

export function useDeals(companyId: string, filters: DealListFilters) {
  const read = useCompanyRead(companyId);
  return useInfiniteQuery({
    queryKey: dealKeys.list(companyId, filters),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => read(`/api/mobile/deals?${queryString({ status: filters.status, type: filters.type, due: filters.due, q: filters.search.trim(), page: pageParam })}`, mobileDealListSchema, signal),
    getNextPageParam: (last: MobileDealList) => (last.hasMore ? last.page + 1 : undefined),
  });
}

export function useDeal(companyId: string, dealId: string) {
  const read = useCompanyRead(companyId);
  return useQuery({
    queryKey: dealKeys.detail(companyId, dealId),
    enabled: isDealId(dealId),
    queryFn: ({ signal }) => read(`/api/mobile/deals/${dealId}`, mobileDealDetailSchema, signal),
  });
}

/** A lead's deals, and what a new one starts with. */
export function useLeadDeals(companyId: string, leadId: string, enabled = true) {
  const read = useCompanyRead(companyId);
  return useQuery({
    queryKey: dealKeys.lead(companyId, leadId),
    enabled: enabled && isLeadId(leadId),
    queryFn: ({ signal }) => read(`/api/mobile/leads/${leadId}/deals`, mobileLeadDealsSchema, signal),
  });
}

export function usePropertyDeals(companyId: string, propertyId: string, enabled = true) {
  const read = useCompanyRead(companyId);
  return useQuery({
    queryKey: dealKeys.property(companyId, propertyId),
    enabled: enabled && isPropertyId(propertyId),
    queryFn: ({ signal }) => read(`/api/mobile/inventory/properties/${propertyId}/deals`, mobilePropertyDealsSchema, signal),
  });
}

/** Inventory that matches what was typed; asked from two letters on. */
export function useDealPropertyChoices(companyId: string, search: string) {
  const { api } = useSession();
  const term = search.trim();
  return useQuery({
    queryKey: dealKeys.choices(companyId, term),
    enabled: term.length >= 2,
    queryFn: async ({ signal }) => (await api.request(`/api/deals/properties?${queryString({ search: term })}`, { schema: dealPropertyChoicesSchema, signal })).properties,
  });
}

/** A deal also moves its lead, and reserves, sells or frees its property. */
const refresh = (queryClient: QueryClient, companyId: string) => Promise.all([
  queryClient.invalidateQueries({ queryKey: dealKeys.all(companyId) }),
  queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) }),
  queryClient.invalidateQueries({ queryKey: inventoryKeys.all(companyId) }),
]);

export function useCreateDeal(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (body: Record<string, unknown>) => api.request("/api/deals", { method: "POST", body, schema: z.object({ id: z.string().min(1) }), organizationId: companyId }),
    onSuccess: () => { void refresh(queryClient, companyId); },
  });
}

/** One change to a deal: `path` is what follows /api/deals/[id] ("move", "notes"; "" for its terms). */
export interface DealChange { path: string; body: Record<string, unknown>; method?: "POST" | "PATCH" }

export function useChangeDeal(companyId: string, dealId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: ({ path, body, method = "POST" }: DealChange) => {
      if (!isDealId(dealId)) throw new ApiError(0, "INVALID_PATH", "This deal is unavailable.");
      return api.request(`/api/deals/${dealId}${path ? `/${path}` : ""}`, { method, body, schema: z.unknown(), organizationId: companyId });
    },
    // Also after a refusal: a colleague may have changed the deal meanwhile.
    onSettled: () => { void refresh(queryClient, companyId); },
  });
}

/* ---- Documents. Private files: the server checks who asks for each one, every time. ------------------------------ */

export const dealFilePath = (dealId: string, fileId: string) => `/api/deals/${dealId}/documents/${fileId}/content`;

export interface PapersAdded { added: number; failed: number; reason: string | null }

/** Adds files to one paper of the checklist (or "OTHER", with its name), one after the other. */
export function useAddDealPapers(companyId: string, dealId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: savesWhen<PapersAdded>(result => result.added > 0),
    mutationFn: async ({ papers, item, label = "", identity = false }: { papers: readonly Paper[]; item: string; label?: string; identity?: boolean }): Promise<PapersAdded> => {
      if (!isDealId(dealId)) throw new ApiError(0, "INVALID_PATH", "This deal is unavailable.");
      let added = 0, reason: string | null = null;
      for (const paper of papers) {
        try {
          await api.request(`/api/deals/${dealId}/documents`, {
            method: "POST",
            schema: z.object({ id: z.string() }),
            organizationId: companyId,
            raw: {
              bytes: new Uint8Array(await paper.file.arrayBuffer()),
              contentType: paper.mimeType,
              // Encoded, because a header cannot carry Arabic.
              headers: { "x-file-name": encodeURIComponent(paper.name), "x-document-item": item, "x-document-label": encodeURIComponent(label.trim()), "x-document-identity": identity ? "1" : "" },
            },
          });
          added += 1;
        } catch (error) {
          reason ??= error instanceof ApiError ? error.message : "The file could not be read.";
          if (error instanceof ApiError && [0, 401, 403, 404, 409].includes(error.status)) break;
        }
      }
      return { added, failed: papers.length - added, reason };
    },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: dealKeys.all(companyId) }); },
  });
}

/** Deletes the copies the camera and the pickers made, once they are sent or given up. */
export const forgetPapers = (papers: readonly Paper[]) => papers.forEach(paper => forgetCacheCopy(paper.file.uri));

/**
 * Downloads one file for the member to look at. Opening an ID is recorded on the server each time,
 * so this never repeats by itself.
 */
export function useOpenDealFile(dealId: string) {
  const { api } = useSession();
  return async (fileId: string, name: string) => {
    if (!isDealId(dealId) || !isDealId(fileId)) throw new ApiError(0, "INVALID_PATH", "This file is unavailable.");
    const source = await api.authorized(dealFilePath(dealId, fileId));
    try {
      return await downloadPrivateFile(source, fileId, name);
    } catch {
      throw new ApiError(0, "DOWNLOAD_FAILED", "The file did not open. Check your connection, and that it is still on this deal.");
    }
  };
}

export function useDealPhoto(companyId: string, dealId: string, fileId: string, name: string) {
  const open = useOpenDealFile(dealId);
  return useQuery({
    queryKey: [companyId, "deal-photo", dealId, fileId],
    queryFn: () => open(fileId, name),
    staleTime: Infinity, gcTime: 0, retry: false, refetchOnMount: false, refetchOnReconnect: false, refetchOnWindowFocus: false,
  });
}
