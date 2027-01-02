import { createHash } from "node:crypto";

import { pushMessage, type AnyNotificationType } from "./notifications";

/**
 * Push delivery (docs/MOBILE_APP.md#push), without Firebase or the database so the rules can be
 * tested: each notification is marked as handed over before anything is sent (a push is a hint,
 * sent at most once; the notification stays in the app's list either way), goes to the recipient's
 * phones or, for the ADMIN audience, to every active owner's and administrator's, and phones that
 * FCM reports as no longer registered are removed.
 */

export interface PendingNotification {
  id: string;
  organizationId: string;
  audience: "MEMBER" | "ADMIN";
  recipientMembershipId: string | null;
  type: AnyNotificationType;
  leadId: string | null;
}

export interface PushDevice {
  id: string;
  token: string;
}

export interface PushPorts {
  devicesFor: (notification: PendingNotification) => Promise<PushDevice[]>;
  markPushed: (organizationId: string, ids: string[]) => Promise<void>;
  /** Sends one message to the tokens; returns the tokens FCM reports as no longer registered. */
  send: (tokens: string[], message: ReturnType<typeof pushMessage>) => Promise<{ unregistered: string[]; sent: number }>;
  removeDevices: (organizationId: string, ids: string[]) => Promise<void>;
}

export interface PushSummary {
  notifications: number;
  sent: number;
  removedDevices: number;
}

export async function deliverPush(pending: readonly PendingNotification[], ports: PushPorts): Promise<PushSummary> {
  const summary: PushSummary = { notifications: 0, sent: 0, removedDevices: 0 };
  const byCompany = new Map<string, PendingNotification[]>();
  for (const notification of pending) byCompany.set(notification.organizationId, [...(byCompany.get(notification.organizationId) ?? []), notification]);

  for (const [organizationId, notifications] of byCompany) {
    await ports.markPushed(organizationId, notifications.map(notification => notification.id));
    summary.notifications += notifications.length;
    const stale = new Set<string>();
    for (const notification of notifications) {
      // A MEMBER notification without a recipient has nobody to go to.
      if (notification.audience === "MEMBER" && !notification.recipientMembershipId) continue;
      const devices = (await ports.devicesFor(notification)).filter(device => !stale.has(device.id));
      if (!devices.length) continue;
      const result = await ports.send(devices.map(device => device.token), pushMessage(notification));
      summary.sent += result.sent;
      for (const token of result.unregistered) {
        const device = devices.find(entry => entry.token === token);
        if (device) stale.add(device.id);
      }
    }
    if (stale.size) {
      await ports.removeDevices(organizationId, [...stale]);
      summary.removedDevices += stale.size;
    }
  }
  return summary;
}

/** A colleague a live call rings for, with the notification the invitation made. */
export interface RungPhone { membershipId: string; notificationId: string }

/**
 * Rings the phones of those invited to a live video call. Their notifications are marked as handed over
 * first, so the worker's round does not push the same invitation again a minute later.
 */
export async function ringPhones(rung: readonly RungPhone[], ports: {
  markPushed: (notificationIds: string[]) => Promise<void>;
  devicesFor: (membershipId: string) => Promise<PushDevice[]>;
  send: (tokens: string[]) => Promise<{ unregistered: string[]; sent: number }>;
  removeDevices: (ids: string[]) => Promise<void>;
}): Promise<{ sent: number; removedDevices: number }> {
  if (!rung.length) return { sent: 0, removedDevices: 0 };
  const devices = (await Promise.all(rung.map(person => ports.devicesFor(person.membershipId)))).flat();
  await ports.markPushed(rung.map(person => person.notificationId));
  if (!devices.length) return { sent: 0, removedDevices: 0 };
  const { sent, unregistered } = await ports.send(devices.map(device => device.token));
  const stale = devices.filter(device => unregistered.includes(device.token)).map(device => device.id);
  if (stale.length) await ports.removeDevices(stale);
  return { sent, removedDevices: stale.length };
}

/** FCM's answers that mean the token will never work again. */
export const UNREGISTERED_CODES = ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"] as const;

/** One phone, one row: a stable id from its FCM token (UUID-shaped, version 5 bits), so registering again replaces it. */
export function deviceId(token: string) {
  const hex = createHash("sha256").update(`estateos-mobile-device:${token}`).digest("hex");
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
