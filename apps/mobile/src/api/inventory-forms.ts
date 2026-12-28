import {
  inventoryOptionsSchema,
  listingRecordBody,
  listingRecordSchema,
  mergeChanges,
  newListingBody,
  projectBuildingsSchema,
  propertyRecordBody,
  propertyRecordSchema,
  savedListingSchema,
  savedPropertySchema,
  type ListingRecord,
  type PropertyRecord,
} from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { SAVES, savesWhen } from "@/lib/haptics";

import { ApiError } from "./client";
import { inventoryKeys, isPropertyId } from "./inventory";
import { refreshLeadProperties } from "./lead-properties";
import { inCompany } from "./leads";

/*
 * Adding and editing properties and listings. The records are read and saved through the web's own
 * endpoints (/api/inventory/...), which check the member's role and every rule. Keys sit under
 * [companyId, "inventory"], so any inventory change refreshes them too.
 */

type Api = ReturnType<typeof useSession>["api"];

const recordKey = (companyId: string, kind: string, id: string) => [...inventoryKeys.all(companyId), "record", kind, id] as const;
const readProperty = (api: Api, id: string, signal?: AbortSignal) => api.request(`/api/inventory/properties/${id}`, { schema: propertyRecordSchema, signal });
const readListing = (api: Api, id: string, signal?: AbortSignal) => api.request(`/api/inventory/listings/${id}`, { schema: listingRecordSchema, signal });

/** The whole record, asked for each time a form opens so it never starts from an old copy. */
export function usePropertyRecord(companyId: string, propertyId: string, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: recordKey(companyId, "property", propertyId),
    enabled: enabled && isPropertyId(propertyId),
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const record = await readProperty(api, propertyId, signal);
      return inCompany({ companyId: record.organizationId, record }, companyId, queryClient, uid).record;
    },
  });
}

export function useListingRecord(companyId: string, listingId: string, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: recordKey(companyId, "listing", listingId),
    enabled: enabled && isPropertyId(listingId),
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const record = await readListing(api, listingId, signal);
      return inCompany({ companyId: record.organizationId, record }, companyId, queryClient, uid).record;
    },
  });
}

/** The member's own membership, and the agents an owner or administrator can assign. */
export function useInventoryOptions(companyId: string, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: [...inventoryKeys.all(companyId), "options"],
    enabled,
    queryFn: async ({ signal }) => inCompany(await api.request("/api/mobile/inventory/options", { schema: inventoryOptionsSchema, signal }), companyId, queryClient, uid),
  });
}

export function useProjectBuildings(companyId: string, projectId: string | null) {
  const { api } = useSession();
  return useQuery({
    queryKey: [...inventoryKeys.all(companyId), "buildings", projectId],
    enabled: projectId !== null,
    queryFn: async ({ signal }) => (await api.request(`/api/inventory/buildings?projectId=${projectId}&limit=100`, { schema: projectBuildingsSchema, signal })).buildings,
  });
}

/** Lists, the property page, projects' units and leads' shortlists all show what changed. */
const refresh = (queryClient: QueryClient, companyId: string) => Promise.all([
  queryClient.invalidateQueries({ queryKey: inventoryKeys.all(companyId) }),
  queryClient.invalidateQueries({ queryKey: [companyId, "projects"] }),
  refreshLeadProperties(queryClient, companyId),
]);

export interface Saved { id: string; changed: boolean }

/** An edit on top of the record as it is now (see `mergeChanges`). */
async function patch(api: Api, companyId: string, path: string, opened: Record<string, unknown> | null, latest: Record<string, unknown> | null, body: Record<string, unknown>): Promise<boolean> {
  if (!opened || !latest) throw new ApiError(409, "NOT_EDITABLE", "This record holds details the app cannot save. Edit it on the EstateOS website.");
  const merged = mergeChanges(opened, latest, body);
  if (!merged.ok) throw new ApiError(409, "CONFLICT", merged.message);
  if (merged.changed) await api.request(path, { method: "PATCH", body: merged.body, schema: z.unknown(), organizationId: companyId });
  return merged.changed;
}

/** Adds a property (`opened` null), or saves the changes to one. */
export function useSaveProperty(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: savesWhen<Saved>(saved => saved.changed),
    mutationFn: async ({ opened, body }: { opened: PropertyRecord | null; body: Record<string, unknown> }): Promise<Saved> => {
      if (!opened) {
        const saved = await api.request("/api/inventory/properties", { method: "POST", body, schema: savedPropertySchema, organizationId: companyId });
        return { id: saved.property.id, changed: true };
      }
      const latest = await readProperty(api, opened.id);
      return { id: opened.id, changed: await patch(api, companyId, `/api/inventory/properties/${opened.id}`, propertyRecordBody(opened), propertyRecordBody(latest), body) };
    },
    onSuccess: () => refresh(queryClient, companyId),
  });
}

/** Adds a listing to a property, as a draft, or saves the changes to one. */
export function useSaveListing(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: savesWhen<Saved>(saved => saved.changed),
    mutationFn: async ({ opened, propertyId, body }: { opened: ListingRecord | null; propertyId: string; body: Record<string, unknown> }): Promise<Saved> => {
      if (!opened) {
        const saved = await api.request("/api/inventory/listings", { method: "POST", body: newListingBody(body, propertyId), schema: savedListingSchema, organizationId: companyId });
        return { id: saved.propertyListing.id, changed: true };
      }
      const latest = await readListing(api, opened.id);
      return { id: opened.id, changed: await patch(api, companyId, `/api/inventory/listings/${opened.id}`, listingRecordBody(opened), listingRecordBody(latest), body) };
    },
    onSuccess: () => refresh(queryClient, companyId),
  });
}

/** Takes a listing one step on; refused when someone else moved it first. */
export function useListingStep(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: ({ listingId, from, to }: { listingId: string; from: string; to: string }) =>
      api.request(`/api/inventory/listings/${listingId}/status`, { method: "POST", body: { expectedStatus: from, status: to }, schema: z.unknown(), organizationId: companyId }),
    // Also after a refusal: the status shown was out of date.
    onSettled: () => refresh(queryClient, companyId),
  });
}
