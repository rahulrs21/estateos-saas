import { interestRequest, leadPropertiesSchema, needsSaving, type InterestStatus, type LeadProperties } from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { ApiError } from "./client";
import { inCompany, isLeadId, leadKeys } from "./leads";
import { taskKeys } from "./tasks";

/*
 * A lead's property shortlist and viewings, through the web's own endpoints. Managers have no
 * inventory access and get a 403; an archived lead answers 404. The key sits under the lead keys,
 * so a change to leads refreshes it too.
 */

type Api = ReturnType<typeof useSession>["api"];

export const leadPropertiesKey = (companyId: string, leadId: string) => [...leadKeys.all(companyId), "properties", leadId] as const;

const path = (leadId: string) => `/api/leads/${leadId}/properties`;
const read = (api: Api, leadId: string, signal?: AbortSignal): Promise<LeadProperties> => api.request(path(leadId), { schema: leadPropertiesSchema, signal });

export function useLeadProperties(companyId: string, leadId: string, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: leadPropertiesKey(companyId, leadId),
    enabled: enabled && isLeadId(leadId),
    queryFn: async ({ signal }) => {
      const data = await read(api, leadId, signal);
      inCompany({ companyId: data.organizationId }, companyId, queryClient, uid);
      return data;
    },
  });
}

/** What a shortlist or viewing change shows up in: the lead, its insights, the lists and the tasks. */
export function refreshLeadProperties(queryClient: QueryClient, companyId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) }),
    queryClient.invalidateQueries({ queryKey: taskKeys.all(companyId) }),
  ]);
}

export interface InterestChange {
  propertyId: string;
  status: InterestStatus;
  /** Left out, the feedback already recorded stays. */
  notes?: string | null;
  /** The shortlist the member was looking at: the server refuses a change based on an older one. */
  from: LeadProperties;
}

async function saveInterest(api: Api, companyId: string, leadId: string, { propertyId, status, notes, from }: InterestChange) {
  const request = interestRequest(from, leadId, propertyId, status, notes);
  if (!request.ok) throw new ApiError(400, "VALIDATION_ERROR", request.message);
  await api.request(path(leadId), { method: "POST", body: request.body, schema: z.unknown(), organizationId: companyId });
}

/** Saves a property to the lead's shortlist, records the customer's interest, or removes it. */
export function useSaveInterest(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (change: InterestChange) => saveInterest(api, companyId, leadId, change),
    // Also after a refusal: someone else may have changed it.
    onSettled: () => refreshLeadProperties(queryClient, companyId),
  });
}

/** Before a viewing is booked: the server takes only properties on the lead's shortlist. */
export async function saveBeforeViewing(api: Api, companyId: string, leadId: string, propertyId: string) {
  const from = await read(api, leadId);
  if (needsSaving(from, propertyId)) await saveInterest(api, companyId, leadId, { propertyId, status: "SAVED", from });
}

/** Records how a viewing went, or the customer's answer while it is still planned. */
export function useUpdateViewing(companyId: string, leadId: string, viewingId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (body: Record<string, unknown>) => {
      if (!isLeadId(leadId) || !isLeadId(viewingId)) throw new ApiError(0, "INVALID_PATH", "This viewing is unavailable.");
      return api.request(`/api/leads/${leadId}/viewings/${viewingId}`, { method: "PATCH", body, schema: z.unknown(), organizationId: companyId });
    },
    onSettled: () => refreshLeadProperties(queryClient, companyId),
  });
}
