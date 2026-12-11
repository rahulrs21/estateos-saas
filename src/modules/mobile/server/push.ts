import "server-only";

import { getMessaging } from "firebase-admin/messaging";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";
import { asServer, sdk } from "@/modules/communications/server/data";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { deliverPush, UNREGISTERED_CODES, type PendingNotification } from "../push-delivery";
import type { NotificationType } from "../notifications";

/** Only notifications from the last 15 minutes are pushed; an older one is no longer news (it stays in the app's list). */
const FRESH_MS = 15 * 60_000;
const BATCH = 100;

/**
 * One push round for the automation worker tick (docs/MOBILE_APP.md#push): new in-app
 * notifications go to the recipients' registered phones through FCM, with a fixed title and IDs only.
 */
export async function deliverPushNotifications() {
  const since = new Date(Date.now() - FRESH_MS).toISOString();
  const { notifications } = await asServer("PendingPushNotifications", dc => sdk.pendingPushNotifications(dc, { since, limit: BATCH }));
  if (!notifications.length) return { notifications: 0, sent: 0, removedDevices: 0 };
  const messaging = getMessaging(getFirebaseAdminApp());
  const pending: PendingNotification[] = notifications.map(row => ({
    id: canonicalUuid(row.id),
    organizationId: canonicalUuid(row.organizationId),
    audience: row.audience === "ADMIN" ? "ADMIN" : "MEMBER",
    recipientMembershipId: row.recipientMembershipId ? canonicalUuid(row.recipientMembershipId) : null,
    type: row.type as NotificationType,
    leadId: row.leadId ? canonicalUuid(row.leadId) : null,
  }));
  return deliverPush(pending, {
    devicesFor: async notification => {
      const admins = notification.audience === "ADMIN";
      const data = await asServer("PushDevices", dc => sdk.pushDevices(dc, { organizationId: notification.organizationId, membershipId: notification.recipientMembershipId, admins }));
      return (admins ? data.admins : data.member ?? []).map(device => ({ id: canonicalUuid(device.id), token: device.token }));
    },
    markPushed: async (organizationId, ids) => { await asServer("MarkNotificationsPushed", dc => sdk.markNotificationsPushed(dc, { organizationId, ids })); },
    removeDevices: async (organizationId, ids) => { await asServer("RemoveMobileDevices", dc => sdk.removeMobileDevices(dc, { organizationId, ids })); },
    send: async (tokens, message) => {
      const result = await messaging.sendEachForMulticast({
        tokens,
        notification: { title: message.title, body: message.body },
        data: message.data,
        android: { priority: "high" },
        apns: { payload: { aps: { sound: "default" } } },
      });
      const unregistered = result.responses.flatMap((response, index) =>
        !response.success && (UNREGISTERED_CODES as readonly string[]).includes(response.error?.code ?? "") ? [tokens[index]!] : []);
      return { sent: result.successCount, unregistered };
    },
  });
}
