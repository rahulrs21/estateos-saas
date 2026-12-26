import {
  createdVideoCallSchema, joinedVideoCallSchema, mobileVideoCallDetailSchema, mobileVideoCallListSchema, ringingVideoCallsSchema, subjectVideoCallsSchema,
  type CallSubject, type MobileVideoCallDetail, type MobileVideoCallList, type videoCallCreateRequest, type videoCallUpdateRequest,
} from "@estateos/shared/mobile";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { z } from "zod";

import { useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { leadKeys, queryString } from "./leads";

/*
 * Video calls (docs/VIDEO_CALLS.md#phone-app), through the web's own endpoints: the server decides who
 * may see, join, run or end a call. Keys start with the company ID, so switching company drops them.
 */

export const videoKeys = {
  all: (companyId: string) => [companyId, "video"] as const,
  list: (companyId: string) => [companyId, "video", "list"] as const,
  detail: (companyId: string, callId: string) => [companyId, "video", "detail", callId] as const,
  subject: (companyId: string, subject: CallSubject) => [companyId, "video", "subject", subject.kind, subject.id] as const,
  ringing: (companyId: string) => [companyId, "video", "ringing"] as const,
};

/** As often as the web looks for a ringing call; a push makes the phone look at once. */
const RINGING_MS = 5_000;
const LIST_MS = 20_000;
const DETAIL_MS = 15_000;

const path = (callId: string) => `/api/video/calls/${encodeURIComponent(callId)}`;

/** Live now, coming up, and the past page by page. */
export function useVideoCalls(companyId: string) {
  const { api } = useSession();
  const focused = useIsFocused();
  return useInfiniteQuery({
    queryKey: videoKeys.list(companyId),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => api.request(`/api/video/calls?${queryString({ page: pageParam })}`, { schema: mobileVideoCallListSchema, signal }),
    getNextPageParam: (last: MobileVideoCallList) => (last.hasMore ? last.page + 1 : undefined),
    // Only the top of the list changes by itself; someone reading far down is not refreshed under their finger.
    refetchInterval: query => (focused && (query.state.data?.pages.length ?? 0) <= 1 ? LIST_MS : false),
  });
}

/** `live`: the member is in the call, which is not a screen that can lose focus. */
export function useVideoCallDetail(companyId: string, callId: string, live?: { initial: MobileVideoCallDetail }) {
  const { api } = useSession();
  return useQuery({
    queryKey: videoKeys.detail(companyId, callId),
    queryFn: ({ signal }) => api.request(path(callId), { schema: mobileVideoCallDetailSchema, signal }),
    enabled: Boolean(callId),
    initialData: live?.initial,
    refetchInterval: query => (live || query.state.data?.status === "LIVE" || query.state.data?.status === "SCHEDULED" ? DETAIL_MS : false),
  });
}

/** The calls with one lead or contact. */
export function useSubjectVideoCalls(companyId: string, subject: CallSubject, enabled = true) {
  const { api } = useSession();
  return useQuery({
    queryKey: videoKeys.subject(companyId, subject),
    enabled,
    queryFn: ({ signal }) => api.request(`/api/video/subject?${queryString({ leadId: subject.kind === "LEAD" ? subject.id : null, contactId: subject.kind === "CONTACT" ? subject.id : null })}`, { schema: subjectVideoCallsSchema, signal }),
  });
}

/** Calls ringing for the member now. Asked only while the app is open; closed, a push says it. */
export function useRingingVideoCalls(companyId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: videoKeys.ringing(companyId),
    queryFn: ({ signal }) => api.request("/api/video/ringing", { schema: ringingVideoCallsSchema, signal }),
    refetchInterval: RINGING_MS,
    staleTime: 0,
    retry: false,
  });
}

/** After any change or call: the lists, the call and the client. */
export function useRefreshVideo(companyId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: videoKeys.all(companyId) });
    // A client call shows in the lead's activity.
    void queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
  };
}

export function useCreateVideoCall(companyId: string) {
  const { api } = useSession();
  const refresh = useRefreshVideo(companyId);
  return useMutation({
    meta: SAVES,
    mutationFn: (request: ReturnType<typeof videoCallCreateRequest>) => api.request("/api/video/calls", { method: "POST", body: request, schema: createdVideoCallSchema, organizationId: companyId }),
    onSuccess: refresh,
  });
}

export function useUpdateVideoCall(companyId: string, callId: string) {
  const { api } = useSession();
  const refresh = useRefreshVideo(companyId);
  return useMutation({
    meta: SAVES,
    mutationFn: (request: ReturnType<typeof videoCallUpdateRequest>) => api.request(path(callId), { method: "PUT", body: request, schema: z.unknown(), organizationId: companyId }),
    // Also after a refusal: someone else may have changed the call.
    onSettled: refresh,
  });
}

/** A pass to the room, and the call as it is now. A planned call starts with the first person who joins. */
export function useJoinVideoCall(companyId: string) {
  const { api } = useSession();
  return useMutation({
    mutationFn: (callId: string) => api.request(`${path(callId)}/join`, { method: "POST", body: {}, schema: joinedVideoCallSchema, organizationId: companyId }),
  });
}

export type VideoCallAction =
  | { type: "end" }
  | { type: "cancel" }
  | { type: "decline" }
  | { type: "invite"; membershipIds: string[] }
  | { type: "notes"; notes: string | null }
  | { type: "link"; guestAccess: boolean; waitingRoom: boolean; replace?: boolean }
  | { type: "moderate"; identity: string; action: "MUTE" | "REMOVE" }
  | { type: "guest"; guestId: string; decision: "ADMIT" | "DENY" };

/** Where each action goes and what it sends: the web's endpoints, one for each. */
export function videoCallActionRequest(callId: string, action: VideoCallAction): { path: string; body: Record<string, unknown> } {
  if (action.type === "guest") return { path: `${path(callId)}/guests/${encodeURIComponent(action.guestId)}`, body: { decision: action.decision } };
  const { type, ...body } = action;
  return { path: `${path(callId)}/${type}`, body };
}

/** Everything else a member does with a call. Quiet while talking: only what is saved for later vibrates. */
export function useVideoCallAction(companyId: string, callId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const refresh = useRefreshVideo(companyId);
  return useMutation({
    mutationFn: async (action: VideoCallAction) => {
      const request = videoCallActionRequest(callId, action);
      const options = { method: "POST", body: request.body, organizationId: companyId } as const;
      if (action.type !== "link") return void await api.request(request.path, { ...options, schema: z.unknown() });
      // Answers with the changed call: shown at once, so the switches never jump back while the page loads again.
      queryClient.setQueryData(videoKeys.detail(companyId, callId), await api.request(request.path, { ...options, schema: mobileVideoCallDetailSchema }));
    },
    onSettled: refresh,
  });
}
