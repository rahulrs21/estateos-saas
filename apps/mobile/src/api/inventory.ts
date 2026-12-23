import {
  mobileInventoryListSchema,
  mobilePropertyDetailSchema,
  propertyLeadsSchema,
  type MobileInventoryList,
  type MobileInventoryQuery,
} from "@estateos/shared/mobile";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { inCompany, isLeadId, queryString } from "./leads";

/*
 * Inventory in the active company, read-only (GET /api/mobile/inventory). Keys start with the
 * company ID, so switching company drops them: [companyId, "inventory", "list", filters] and
 * [companyId, "inventory", "property", propertyId].
 */

export interface InventoryFilters {
  view: MobileInventoryQuery["view"];
  search: string;
  propertyStatus: MobileInventoryQuery["propertyStatus"] | null;
  listingStatus: MobileInventoryQuery["listingStatus"] | null;
}

/** The design's default: "Available" properties and listings on the market. */
export const DEFAULT_INVENTORY_FILTERS: InventoryFilters = { view: "properties", search: "", propertyStatus: "AVAILABLE", listingStatus: "ACTIVE" };

export const inventoryKeys = {
  all: (companyId: string) => [companyId, "inventory"] as const,
  list: (companyId: string, filters: InventoryFilters) => [companyId, "inventory", "list", filters] as const,
  property: (companyId: string, propertyId: string) => [companyId, "inventory", "property", propertyId] as const,
  leads: (companyId: string, propertyId: string) => [companyId, "inventory", "leads", propertyId] as const,
};

export function inventoryListPath(filters: InventoryFilters, page: number) {
  return `/api/mobile/inventory?${queryString({
    view: filters.view,
    search: filters.search.trim(),
    propertyStatus: filters.propertyStatus,
    listingStatus: filters.listingStatus,
    page,
  })}`;
}

/** Property IDs are UUIDs, like lead IDs; anything else never reaches the server. */
export const isPropertyId = isLeadId;

/** A photo's address on the server; the image request carries the bearer token. */
export const inventoryMediaPath = (mediaId: string) => `/api/inventory/media/${encodeURIComponent(mediaId)}/content`;

export function useInventory(companyId: string, filters: InventoryFilters, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: inventoryKeys.list(companyId, filters),
    enabled,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      inCompany(await api.request(inventoryListPath(filters, pageParam), { schema: mobileInventoryListSchema, signal }), companyId, queryClient, uid),
    getNextPageParam: (last: MobileInventoryList) => (last.hasNext ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useProperty(companyId: string, propertyId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: inventoryKeys.property(companyId, propertyId),
    enabled: isPropertyId(propertyId),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(`/api/mobile/inventory/properties/${propertyId}`, { schema: mobilePropertyDetailSchema, signal }), companyId, queryClient, uid),
  });
}

/**
 * The member's leads whose requirements fit the property (EstateOS rules, no AI allowance). Asked
 * for once the property itself has loaded, which is where the company is checked.
 */
export function usePropertyLeads(companyId: string, propertyId: string, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: inventoryKeys.leads(companyId, propertyId),
    enabled: enabled && isPropertyId(propertyId),
    queryFn: ({ signal }) => api.request(`/api/ai/sales/properties/${propertyId}/leads`, { schema: propertyLeadsSchema, signal }),
    staleTime: 60_000,
  });
}

export interface ViewingRequest {
  leadId: string;
  propertyId: string;
  /** ISO time, in the future and within a year (the server checks again). */
  scheduledAt: string;
  /** Who attends: the signed-in member. */
  assignedMembershipId: string;
  notes: string | null;
}

/**
 * Books a viewing of a property with a lead through the web's own endpoint
 * (POST /api/leads/[leadId]/viewings); the server checks the member's access to both.
 */
export function useBookViewing(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: ({ leadId, ...body }: ViewingRequest) =>
      api.request(`/api/leads/${leadId}/viewings`, { method: "POST", body: { ...body, customerConfirmation: "PENDING" }, schema: z.unknown(), organizationId: companyId }),
    onSuccess: (_data, { leadId }) => Promise.all([
      queryClient.invalidateQueries({ queryKey: [companyId, "leads", "detail", leadId] }),
      queryClient.invalidateQueries({ queryKey: [companyId, "leads", "insights", leadId] }),
      queryClient.invalidateQueries({ queryKey: [companyId, "tasks"] }),
    ]),
  });
}
