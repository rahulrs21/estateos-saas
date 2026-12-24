import {
  createdMeetingSchema, meetingAttendeesSchema, mobileMeetingDetailSchema, mobileMeetingListSchema,
  type CallSubject, type meetingCreateRequest, type MeetingRange, type meetingUpdateRequest, type MobileMeetingList,
} from "@estateos/shared/mobile";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { AI_TIMEOUT_MS } from "./client";
import { leadKeys, queryString } from "./leads";
import { taskKeys } from "./tasks";

/*
 * Meetings, through the web's Communication Hub endpoints: the server decides who may see, schedule
 * or change them. Keys start with the company ID, so switching company drops them.
 */

export const meetingKeys = {
  all: (companyId: string) => [companyId, "meetings"] as const,
  list: (companyId: string, range: MeetingRange, subject: CallSubject | null) => [companyId, "meetings", "list", range, subject?.kind ?? null, subject?.id ?? null] as const,
  detail: (companyId: string, meetingId: string) => [companyId, "meetings", "detail", meetingId] as const,
  attendees: (companyId: string) => [companyId, "meetings", "attendees"] as const,
};

const path = (meetingId: string) => `/api/communications/meetings/${encodeURIComponent(meetingId)}`;

/** The meetings the member may see, or those with one customer. */
export function useMeetings(companyId: string, range: MeetingRange, subject: CallSubject | null = null, enabled = true) {
  const { api } = useSession();
  return useInfiniteQuery({
    queryKey: meetingKeys.list(companyId, range, subject),
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => api.request(
      `/api/communications/meetings?${queryString({ when: range, page: pageParam, leadId: subject?.kind === "LEAD" ? subject.id : null, contactId: subject?.kind === "CONTACT" ? subject.id : null })}`,
      { schema: mobileMeetingListSchema, signal },
    ),
    getNextPageParam: (last: MobileMeetingList) => (last.hasMore ? last.page + 1 : undefined),
  });
}

export function useMeeting(companyId: string, meetingId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: meetingKeys.detail(companyId, meetingId),
    queryFn: ({ signal }) => api.request(path(meetingId), { schema: mobileMeetingDetailSchema, signal }),
    enabled: Boolean(meetingId),
  });
}

/** The colleagues who can be invited to a new meeting. */
export function useMeetingAttendees(companyId: string, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: meetingKeys.attendees(companyId),
    queryFn: ({ signal }) => api.request("/api/communications/meetings/attendees", { schema: meetingAttendeesSchema, signal }),
    enabled,
  });
}

/** Meetings show in lists, on the customer and in the lead's activity; no need to wait for them. */
function useRefreshMeetings(companyId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: meetingKeys.all(companyId) });
    void queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
  };
}

export function useCreateMeeting(companyId: string) {
  const { api } = useSession();
  const refresh = useRefreshMeetings(companyId);
  return useMutation({
    meta: SAVES,
    mutationFn: (request: ReturnType<typeof meetingCreateRequest>) =>
      api.request("/api/communications/meetings", { method: "POST", body: request, schema: createdMeetingSchema, organizationId: companyId }),
    onSuccess: refresh,
  });
}

export function useUpdateMeeting(companyId: string, meetingId: string) {
  const { api } = useSession();
  const refresh = useRefreshMeetings(companyId);
  return useMutation({
    meta: SAVES,
    mutationFn: (request: ReturnType<typeof meetingUpdateRequest>) => api.request(path(meetingId), { method: "PUT", body: request, schema: z.unknown(), organizationId: companyId }),
    // Also after a refusal: someone else may have changed the meeting.
    onSettled: refresh,
  });
}

export interface MeetingOutcome { expectedRevision: number; status: "COMPLETED" | "CANCELLED" | "NO_SHOW"; notes?: string | null }

/** Held (with notes), cancelled, or the customer did not attend. Each is final. */
export function useMeetingStatus(companyId: string, meetingId: string) {
  const { api } = useSession();
  const refresh = useRefreshMeetings(companyId);
  return useMutation({
    meta: SAVES,
    mutationFn: (outcome: MeetingOutcome) => api.request(`${path(meetingId)}/status`, { method: "POST", body: outcome, schema: z.unknown(), organizationId: companyId }),
    onSettled: refresh,
  });
}

/** Asks Claude for a summary of the notes. Counts against the company's AI allowance. */
export function useSummarizeMeeting(companyId: string, meetingId: string) {
  const { api } = useSession();
  const refresh = useRefreshMeetings(companyId);
  return useMutation({
    mutationFn: () => api.request(`${path(meetingId)}/summary`, { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId, timeoutMs: AI_TIMEOUT_MS }),
    onSettled: refresh,
  });
}

export interface SuggestionDecision { index: number; action: "ACCEPT" | "DISMISS"; followUpAt?: string }

/** Accepts a suggestion as a follow-up on the lead, or dismisses it. Each is decided once. */
export function useDecideSuggestion(companyId: string, meetingId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const refresh = useRefreshMeetings(companyId);
  return useMutation({
    meta: SAVES,
    mutationFn: ({ index, ...decision }: SuggestionDecision) =>
      api.request(`${path(meetingId)}/suggestions/${index}/decide`, { method: "POST", body: decision, schema: z.unknown(), organizationId: companyId }),
    onSettled: () => {
      refresh();
      void queryClient.invalidateQueries({ queryKey: taskKeys.all(companyId) });
    },
  });
}
