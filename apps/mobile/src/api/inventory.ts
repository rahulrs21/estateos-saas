import {
  mobileInventoryListSchema,
  mobileInventoryMapSchema,
  mobilePropertyDetailSchema,
  propertyLeadsSchema,
  type MobileInventoryList,
  type MobileCompany,
  type MobileInventoryQuery,
} from "@estateos/shared/mobile";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { SAVES, savesWhen } from "@/lib/haptics";
import type { Photo } from "@/lib/photos";

import { ApiError } from "./client";
import { refreshLeadProperties, saveBeforeViewing } from "./lead-properties";
import { inCompany, isLeadId, queryString } from "./leads";

/*
 * Inventory in the active company (GET /api/mobile/inventory), and photos added to a property. Keys start with the
 * company ID, so switching company drops them: [companyId, "inventory", "list", filters] and
 * [companyId, "inventory", "property", propertyId].
 */

export interface InventoryFilters {
  view: MobileInventoryQuery["view"];
  search: string;
  propertyStatus: MobileInventoryQuery["propertyStatus"] | null;
  listingStatus: MobileInventoryQuery["listingStatus"] | null;
}

/** The area on screen. */
export interface InventoryBounds { south: number; west: number; north: number; east: number }

/** The design's default: "Available" properties and listings on the market. */
export const DEFAULT_INVENTORY_FILTERS: InventoryFilters = { view: "properties", search: "", propertyStatus: "AVAILABLE", listingStatus: "ACTIVE" };

export const inventoryKeys = {
  all: (companyId: string) => [companyId, "inventory"] as const,
  list: (companyId: string, filters: InventoryFilters) => [companyId, "inventory", "list", filters] as const,
  map: (companyId: string, filters: InventoryFilters, bounds: InventoryBounds | null) => [companyId, "inventory", "map", filters, bounds] as const,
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

export function inventoryMapPath(filters: InventoryFilters, bounds: InventoryBounds | null) {
  const edge = (value: number | undefined) => value?.toFixed(4);
  return `/api/mobile/inventory/map?${queryString({
    view: filters.view,
    search: filters.search.trim(),
    propertyStatus: filters.propertyStatus,
    listingStatus: filters.listingStatus,
    south: edge(bounds?.south), north: edge(bounds?.north), west: edge(bounds?.west), east: edge(bounds?.east),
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

/** The pins of one segment: everywhere, or inside `bounds` when there are more than one answer carries. */
export function useInventoryMap(companyId: string, filters: InventoryFilters, bounds: InventoryBounds | null, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: inventoryKeys.map(companyId, filters, bounds),
    enabled,
    queryFn: async ({ signal }) => inCompany(await api.request(inventoryMapPath(filters, bounds), { schema: mobileInventoryMapSchema, signal }), companyId, queryClient, uid),
    placeholderData: keepPreviousData,
    // Moving back over the same area does not ask again.
    staleTime: 60_000,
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

/** Who may add photos to a property; the server decides again (inventory's writeContext). */
export const canAddPhotos = (role: MobileCompany["role"]) => role === "OWNER" || role === "ADMIN";

export interface PhotosAdded {
  added: number;
  failed: number;
  /** Why the first failure happened, in the server's words. */
  reason: string | null;
}

/**
 * Adds photos to a property through the web's own endpoint (POST /api/inventory/media), one after
 * the other so a phone connection carries one at a time. One failure does not lose the others,
 * but a refusal that would meet every photo (no access, offline, signed out) stops the rest.
 */
export function useAddPropertyPhotos(companyId: string, propertyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: savesWhen<PhotosAdded>(result => result.added > 0),
    mutationFn: async ({ photos, onProgress }: { photos: readonly Photo[]; onProgress?: (done: number) => void }): Promise<PhotosAdded> => {
      let added = 0, reason: string | null = null;
      for (const [index, photo] of photos.entries()) {
        onProgress?.(index);
        try {
          await api.request("/api/inventory/media", {
            method: "POST",
            schema: z.object({ id: z.string() }),
            organizationId: companyId,
            raw: {
              bytes: new Uint8Array(await photo.file.arrayBuffer()),
              contentType: photo.mimeType,
              headers: { "x-inventory-parent-type": "properties", "x-inventory-parent-id": propertyId, "x-inventory-media-kind": "PROPERTY_PHOTO", "x-file-name": photo.name },
            },
          });
          added += 1;
        } catch (error) {
          reason ??= error instanceof ApiError ? error.message : "The photo could not be read.";
          if (error instanceof ApiError && [0, 401, 403, 404, 409].includes(error.status)) break;
        }
      }
      return { added, failed: photos.length - added, reason };
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: inventoryKeys.property(companyId, propertyId) }),
      queryClient.invalidateQueries({ queryKey: [companyId, "inventory", "list"] }),
    ]),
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
 * (POST /api/leads/[leadId]/viewings); the server checks the member's access to both. It books
 * only properties on the lead's shortlist, so the property is saved there first when it is not.
 */
export function useBookViewing(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: async ({ leadId, ...body }: ViewingRequest) => {
      await saveBeforeViewing(api, companyId, leadId, body.propertyId);
      return api.request(`/api/leads/${leadId}/viewings`, { method: "POST", body: { ...body, customerConfirmation: "PENDING" }, schema: z.unknown(), organizationId: companyId });
    },
    // Also after a refusal: the property may be on the shortlist by then.
    onSettled: () => refreshLeadProperties(queryClient, companyId),
  });
}
