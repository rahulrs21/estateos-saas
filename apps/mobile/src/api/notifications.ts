import { mobileNotificationsSchema } from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { z } from "zod";

import { useSession } from "@/auth/session";

import { isLeadId } from "./leads";

/** The web bell's own list and read marks, for the phone's Notifications screen. */
export const notificationKeys = { all: (companyId: string) => [companyId, "notifications"] as const };

export function useNotifications(companyId: string) {
  const { api } = useSession();
  const focused = useIsFocused();
  return useQuery({
    queryKey: notificationKeys.all(companyId),
    queryFn: ({ signal }) => api.request("/api/lead-distribution/notifications?limit=50", { schema: mobileNotificationsSchema, signal }),
    // Push brings new ones at once; this keeps the badge right when push is off.
    refetchInterval: focused ? 60_000 : false,
  });
}

export function useMarkNotificationRead(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) => {
      if (!isLeadId(notificationId)) throw new Error("This notification is unavailable.");
      return api.request(`/api/lead-distribution/notifications/${notificationId}/read`, { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(companyId) }),
  });
}

export function useMarkAllNotificationsRead(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.request("/api/lead-distribution/notifications/read-all", { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(companyId) }),
  });
}
