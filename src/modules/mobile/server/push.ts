import "server-only";

import { getMessaging } from "firebase-admin/messaging";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";
import { asServer, sdk } from "@/modules/communications/server/data";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { deliverPush, ringPhones as ring, UNREGISTERED_CODES, type PendingNotification, type RungPhone } from "../push-delivery";
import { callPushMessage, type AnyNotificationType } from "../notifications";

/** Only notifications from the last 15 minutes are pushed; an older one is no longer news (it stays in the app's list). */
const FRESH_MS = 15 * 60_000;
const BATCH = 100;

/** The tokens FCM will never accept again. */
const gone = (tokens: string[], responses: { success: boolean; error?: { code: string } }[]) => responses.flatMap((response, index) =>
  !response.success && (UNREGISTERED_CODES as readonly string[]).includes(response.error?.code ?? "") ? [tokens[index]!] : []);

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
    type: row.type as AnyNotificationType,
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
      return { sent: result.successCount, unregistered: gone(tokens, result.responses) };
    },
  });
}

/**
 * Rings the invited colleagues' phones for a live video call (docs/VIDEO_CALLS.md#push), at once and
 * for as long as the call rings. May throw; the caller (push/server/service) decides what that means.
 */
export async function ringMobileDevices(rung: readonly RungPhone[], call: { organizationId: string; callId: string; ringUntil: string }) {
  const message = callPushMessage(call);
  return ring(rung, {
    markPushed: async ids => { await asServer("MarkNotificationsPushed", dc => sdk.markNotificationsPushed(dc, { organizationId: call.organizationId, ids })); },
    devicesFor: async membershipId => {
      const { member } = await asServer("PushDevices", dc => sdk.pushDevices(dc, { organizationId: call.organizationId, membershipId, admins: false }));
      return (member ?? []).map(device => ({ id: canonicalUuid(device.id), token: device.token }));
    },
    removeDevices: async ids => { await asServer("RemoveMobileDevices", dc => sdk.removeMobileDevices(dc, { organizationId: call.organizationId, ids })); },
    send: async tokens => {
      const result = await getMessaging(getFirebaseAdminApp()).sendEachForMulticast({
        tokens,
        notification: { title: message.title, body: message.body },
        data: message.data,
        // One notification per call: ringing again replaces it. Undelivered, it is dropped when the ring ends.
        android: { priority: "high", ttl: message.seconds * 1000, notification: { tag: `call-${call.callId}` } },
        apns: { headers: { "apns-priority": "10", "apns-expiration": String(Math.floor(Date.parse(call.ringUntil) / 1000)), "apns-collapse-id": `call-${call.callId}` }, payload: { aps: { sound: "default" } } },
      });
      return { sent: result.successCount, unregistered: gone(tokens, result.responses) };
    },
  });
}
