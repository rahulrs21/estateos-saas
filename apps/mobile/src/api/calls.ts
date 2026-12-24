import {
  callListQuery, loggedCallSchema, mobileCallDetailSchema, mobileCallHistorySchema, mobileCallListSchema,
  type CallFilters, type callLogRequest, type CallSubject, type callUpdateRequest, type MobileCallList,
} from "@estateos/shared/mobile";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { leadKeys, queryString } from "./leads";

/*
 * Calls with a lead or contact, through the web's Communication Hub endpoints: the server decides
 * who may see or log them and checks the company's calling rules.
 */

export const callKeys = {
  all: (companyId: string) => [companyId, "calls"] as const,
  list: (companyId: string, scope: CallSubject | CallFilters) => [companyId, "calls", "list", scope] as const,
  detail: (companyId: string, callId: string) => [companyId, "calls", "detail", callId] as const,
  history: (companyId: string, subject: CallSubject) => [companyId, "calls", subject.kind, subject.id] as const,
};

const customerCallsPath = (subject: CallSubject) => `/api/communications/${subject.kind === "LEAD" ? "leads" : "contacts"}/${encodeURIComponent(subject.id)}/calls`;
const withQuery = (path: string, query: string) => (query ? `${path}?${query}` : path);

/** Every call the member may see, filtered, or all calls with one customer. */
export function useCalls(companyId: string, scope: CallSubject | CallFilters) {
  const { api } = useSession();
  return useInfiniteQuery({
    queryKey: callKeys.list(companyId, scope),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api.request(
      "kind" in scope
        ? withQuery(customerCallsPath(scope), queryString({ offset: pageParam || null }))
        : withQuery("/api/communications/calls", queryString(callListQuery(scope, pageParam, new Date()))),
      { schema: mobileCallListSchema, signal },
    ),
    getNextPageParam: (last: MobileCallList) => (last.hasMore && last.calls.length ? last.offset + last.calls.length : undefined),
  });
}

export function useCall(companyId: string, callId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: callKeys.detail(companyId, callId),
    queryFn: ({ signal }) => api.request(`/api/communications/calls/${encodeURIComponent(callId)}`, { schema: mobileCallDetailSchema, signal }),
    enabled: Boolean(callId),
  });
}

/** Changes what the agent recorded about a call; the server refuses it when someone changed the call meanwhile. */
export function useUpdateCall(companyId: string, callId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (request: ReturnType<typeof callUpdateRequest>) =>
      api.request(`/api/communications/calls/${encodeURIComponent(callId)}`, { method: "PUT", body: request, schema: mobileCallDetailSchema, organizationId: companyId }),
    onSuccess: call => {
      queryClient.setQueryData(callKeys.detail(companyId, callId), call);
      // An outcome can put the number on the do-not-call list, which the customer's history tells.
      void queryClient.invalidateQueries({ queryKey: callKeys.all(companyId) });
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey: callKeys.detail(companyId, callId) }); },
  });
}

/** The latest calls, and whether each number on record may be called. */
export function useCallHistory(companyId: string, subject: CallSubject, enabled = true) {
  const { api } = useSession();
  return useQuery({
    queryKey: callKeys.history(companyId, subject),
    queryFn: ({ signal }) => api.request(customerCallsPath(subject), { schema: mobileCallHistorySchema, signal }),
    enabled: enabled && Boolean(subject.id),
  });
}

/** Saves a call that already took place. The request carries its own ID, so sending it twice logs it once. */
export function useLogCall(companyId: string, subject: CallSubject) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (request: ReturnType<typeof callLogRequest>) =>
      api.request("/api/communications/calls", { method: "POST", body: request, schema: loggedCallSchema, organizationId: companyId }),
    onSuccess: () => {
      // The call also shows in the lead's activity, and a follow-up in its tasks; no need to wait for them.
      void queryClient.invalidateQueries({ queryKey: callKeys.all(companyId) });
      void queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
    },
  });
}
