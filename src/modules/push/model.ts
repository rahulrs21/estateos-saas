import { createHash } from "node:crypto";
import { z } from "zod";

/*
 * Push notifications to browsers (docs/VIDEO_CALLS.md#push), without Firebase or the database, so the rules can be
 * tested. A message carries IDs and the calling colleague's name only: never the call's title, which may name a client.
 */

/** FCM registration tokens: letters, digits, colons, dashes and underscores. */
export const deviceSchema = z.strictObject({token: z.string().trim().min(20).max(512).regex(/^[A-Za-z0-9:_-]+$/, "This device could not be registered.")});

/** One browser, one row: a stable id from its FCM token (UUID-shaped, version 5 bits), so registering again replaces it. */
export function deviceId(token: string) {
  const hex = createHash("sha256").update(`estateos-web-push:${token}`).digest("hex");
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export interface RingingPush { organizationId: string; callId: string; from: string; ringUntil: string }

/** Data only: public/push-sw.js decides what to show. High urgency wakes a sleeping phone; after the ring it is dropped. */
export function callMessage(call: RingingPush, now = Date.now()) {
  const seconds = Math.max(1, Math.min(120, Math.ceil((Date.parse(call.ringUntil) - now) / 1000)));
  return {
    data: {kind: "call", callId: call.callId, organizationId: call.organizationId, from: call.from.slice(0, 120), ringUntil: call.ringUntil},
    webpush: {headers: {TTL: String(seconds), Urgency: "high"}},
  };
}
export const testMessage = () => ({data: {kind: "test"}, webpush: {headers: {TTL: "60", Urgency: "high"}}});
export type PushMessage = {data: Record<string, string>; webpush: {headers: Record<string, string>}};

/** FCM's answers that mean a token will never work again. */
const GONE = new Set(["messaging/registration-token-not-registered", "messaging/invalid-registration-token"]);
export interface PushDevice { id: string; token: string }
export interface PushPorts {
  /** One result per token, in order: null when it was accepted, otherwise FCM's error code. */
  send: (tokens: string[], message: PushMessage) => Promise<Array<string | null>>;
  remove: (ids: string[]) => Promise<void>;
}

/** Sends to every device and forgets those that are gone. */
export async function deliver(devices: readonly PushDevice[], message: PushMessage, ports: PushPorts) {
  if (!devices.length) return {sent: 0, failed: [] as string[]};
  const results = await ports.send(devices.map(device => device.token), message);
  const gone = devices.filter((_, index) => GONE.has(results[index] ?? "")).map(device => device.id);
  if (gone.length) await ports.remove(gone);
  return {sent: results.filter(code => code === null).length, failed: [...new Set(results.filter((code): code is string => code !== null))]};
}
