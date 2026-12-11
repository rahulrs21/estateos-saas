import { z } from "zod";

/**
 * In-app notifications on the phone (the web bell's own list, GET /api/lead-distribution/notifications)
 * and push notifications (docs/MOBILE_APP.md#push). A push never carries names or message text:
 * only a fixed title for the kind of notification and record IDs; the app then reads the record,
 * which the server authorizes again.
 */

export const NOTIFICATION_TYPES = ["LEAD_ASSIGNED", "LEAD_UNASSIGNED", "AUTOMATION", "APPROVAL_REQUESTED", "INBOX_MESSAGE", "INBOX_ASSIGNED", "AI_CALL"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const mobileNotificationsSchema = z.object({
  notifications: z.array(z.object({
    id: z.string().min(1),
    type: z.enum(NOTIFICATION_TYPES),
    title: z.string(),
    body: z.string(),
    readAt: z.string().nullable(),
    createdAt: z.string(),
    lead: z.object({ id: z.string().min(1), fullName: z.string() }).nullable(),
  })),
  total: z.number().int().nonnegative(),
  unread: z.number().int().nonnegative(),
});
export type MobileNotifications = z.infer<typeof mobileNotificationsSchema>;
export type MobileNotification = MobileNotifications["notifications"][number];

/** The only words a push carries: fixed per kind, so no customer name or message reaches Google or the lock screen. */
export const PUSH_TITLES: Record<NotificationType, string> = {
  LEAD_ASSIGNED: "A lead was assigned to you",
  LEAD_UNASSIGNED: "A new lead is waiting in the unassigned queue",
  AUTOMATION: "A workflow needs your attention",
  APPROVAL_REQUESTED: "An approval is waiting for you",
  INBOX_MESSAGE: "New message in the inbox",
  INBOX_ASSIGNED: "A conversation was assigned to you",
  AI_CALL: "An AI call has an update",
};

/** The data a push carries (strings only, as FCM requires). */
export const pushDataSchema = z.object({
  notificationId: z.string().min(1),
  organizationId: z.string().min(1),
  type: z.enum(NOTIFICATION_TYPES),
  leadId: z.string().optional(),
});
export type PushData = z.infer<typeof pushDataSchema>;

/** Builds a push for a notification: the fixed title and IDs only. */
export function pushMessage(notification: { id: string; organizationId: string; type: NotificationType; leadId?: string | null }) {
  const data: PushData = { notificationId: notification.id, organizationId: notification.organizationId, type: notification.type, ...(notification.leadId ? { leadId: notification.leadId } : {}) };
  return { title: PUSH_TITLES[notification.type], body: "Open EstateOS to see it.", data };
}
