import { mobileNotificationsSchema, type MobileNotifications } from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { z } from "zod";

import { useSession } from "@/auth/session";

import { isLeadId } from "./leads";

/** The web bell's own list and read marks, for the phone's Notifications screen. */
export const notificationKeys = { all: (companyId: string) => [companyId, "notifications"] as const };

/** The newest ones only, like the web bell; the screen says so when there may be more. */
export const NOTIFICATIONS_SHOWN = 50;

export function useNotifications(companyId: string) {
  const { api } = useSession();
  const focused = useIsFocused();
  return useQuery({
    queryKey: notificationKeys.all(companyId),
    queryFn: ({ signal }) => api.request(`/api/lead-distribution/notifications?limit=${NOTIFICATIONS_SHOWN}`, { schema: mobileNotificationsSchema, signal }),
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
    // Read at once (the dot and the count drop); put back if the server refuses.
    onMutate: notificationId => markLocally(queryClient, companyId, item => item.id === notificationId),
    onError: (_error, _id, context) => { if (context?.previous) queryClient.setQueryData(notificationKeys.all(companyId), context.previous); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(companyId) }),
  });
}

export function useMarkAllNotificationsRead(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.request("/api/lead-distribution/notifications/read-all", { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId }),
    onMutate: () => markLocally(queryClient, companyId, () => true),
    onError: (_error, _none, context) => { if (context?.previous) queryClient.setQueryData(notificationKeys.all(companyId), context.previous); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(companyId) }),
  });
}

/** Marks the matching unread notifications read in the cached list; returns the list as it was. */
export async function markLocally(queryClient: QueryClient, companyId: string, matches: (item: MobileNotifications["notifications"][number]) => boolean) {
  const key = notificationKeys.all(companyId);
  await queryClient.cancelQueries({ queryKey: key });
  const previous = queryClient.getQueryData<MobileNotifications>(key);
  if (previous) {
    const now = new Date().toISOString();
    let read = 0;
    const notifications = previous.notifications.map(item => {
      if (item.readAt || !matches(item)) return item;
      read += 1;
      return { ...item, readAt: now };
    });
    queryClient.setQueryData<MobileNotifications>(key, { ...previous, notifications, unread: Math.max(0, previous.unread - read) });
  }
  return { previous };
}
