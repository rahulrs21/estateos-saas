import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Client links and guest tokens (docs/VIDEO_CALLS.md#client-links). Both are
 * signatures made with the server's LiveKit secret, separated by purpose, so
 * nothing that opens a call is stored in the database. A link names a call
 * and a version: replacing the link raises the version and the old one fails.
 */

const CALL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sign = (secret: string, ...parts: Array<string | number>) => createHmac("sha256", secret).update(["estateos-video", ...parts].join("\u001f")).digest("base64url");
const same = (a: string, b: string) => { const left = Buffer.from(a), right = Buffer.from(b); return left.length === right.length && timingSafeEqual(left, right); };

/** The part of the address after /call/: the call's ID and its signature. */
export function guestLinkKey(secret: string, callId: string, version: number) {
  if (!CALL_ID.test(callId)) throw new Error("A canonical call ID is required.");
  return `${callId.replaceAll("-", "")}${sign(secret, "link", callId, version)}`;
}

/** The call a key names, before its signature is checked against the call's current version. */
export function readGuestLinkKey(key: string): {callId: string; signature: string} | null {
  const match = /^([0-9a-f]{32})([A-Za-z0-9_-]{43})$/.exec(key);
  if (!match) return null;
  const id = match[1];
  return {callId: `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`, signature: match[2]};
}
export const guestLinkValid = (secret: string, callId: string, version: number, signature: string) => same(sign(secret, "link", callId, version), signature);

/** Proves a browser is the guest it says it is (kept in that tab only). */
export const guestToken = (secret: string, callId: string, guestId: string) => sign(secret, "guest", callId, guestId);
export const guestTokenValid = (secret: string, callId: string, guestId: string, token: string) => same(guestToken(secret, callId, guestId), token);
