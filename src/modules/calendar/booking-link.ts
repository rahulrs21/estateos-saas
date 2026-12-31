import { createHmac, timingSafeEqual } from "node:crypto";

/* How a booking link is made and checked (docs/CALENDAR_PLAN.md, "10B"). A new version makes every earlier link fail. */

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A key of its own, so a booking link proves nothing anywhere else and the server key itself never signs. */
const linkKey = (serverKey: Buffer) => createHmac("sha256", serverKey).update("estateos-viewing-link-v1").digest();
const sign = (serverKey: Buffer, id: string, version: number) => createHmac("sha256", linkKey(serverKey)).update(`${id}\u001f${version}`).digest("base64url");

/** The part of the address after /viewing/: the request's ID and its signature for the current version. Nothing of it is stored. */
export function bookingLinkKey(serverKey: Buffer, id: string, version: number) {
  if (!ID.test(id)) throw new Error("A canonical ID is required.");
  return `${id.replaceAll("-", "")}${sign(serverKey, id, version)}`;
}
export function readBookingLinkKey(key: string): { id: string; signature: string } | null {
  const match = /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})([A-Za-z0-9_-]{43})$/.exec(key);
  return match ? { id: match.slice(1, 6).join("-"), signature: match[6]! } : null;
}
export function bookingLinkValid(serverKey: Buffer, id: string, version: number, signature: string) {
  const expected = Buffer.from(sign(serverKey, id, version)), given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
