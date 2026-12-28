import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { canonicalUuid } from "../organizations/server/identifiers";
import type { ApiScope } from "./model";

/*
 * API keys and webhook signatures (docs/PUBLIC_API.md). Pure apart from randomness.
 * A key is "eos_" and 32 random bytes; it is shown once and only its SHA-256 hash is stored. A slow hash is not needed:
 * 256 random bits cannot be guessed.
 */

const KEY = /^eos_[A-Za-z0-9_-]{43}$/;
export const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

export function generateApiKey() {
  const key = `eos_${randomBytes(32).toString("base64url")}`;
  return { key, prefix: key.slice(0, 12), keyHash: sha256(key) };
}

/** The hash of the key in an Authorization header, or null when there is no well-formed key. */
export function presentedKeyHash(authorization: string | null): string | null {
  const key = /^Bearer ([^\s]+)$/i.exec(authorization?.trim() ?? "")?.[1];
  return key && KEY.test(key) ? sha256(key) : null;
}

export interface StoredKey { scopes: readonly string[]; expiresAt?: string | null; revokedAt?: string | null }
/** Why a key cannot be used now, or null when it can. */
export function keyRefusal(key: StoredKey | null | undefined, now: number): "UNKNOWN" | "REVOKED" | "EXPIRED" | null {
  if (!key) return "UNKNOWN";
  if (key.revokedAt) return "REVOKED";
  if (key.expiresAt && Date.parse(key.expiresAt) <= now) return "EXPIRED";
  return null;
}
export const missingScopes = (key: { scopes: readonly string[] }, needed: readonly ApiScope[]) => needed.filter(scope => !key.scopes.includes(scope));

export const generateSigningSecret = () => `whsec_${randomBytes(32).toString("base64url")}`;

/**
 * Ties an encrypted secret to its company and address. IDs arrive with dashes from some reads and without from others,
 * and the vault compares them as text, so both are always brought to one form here.
 */
export const vaultBinding = (organizationId: string, endpointId: string) => ({ purpose: "webhook-signing-secret", organizationId: canonicalUuid(organizationId), recordId: canonicalUuid(endpointId) });

/** `t=<unix seconds>,v1=<HMAC-SHA256 of "t.body">`: the time is signed too, so an old message cannot be replayed as new. */
export function webhookSignature(body: string, secret: string, nowMs: number) {
  const time = Math.floor(nowMs / 1000);
  return `t=${time},v1=${createHmac("sha256", secret).update(`${time}.${body}`, "utf8").digest("hex")}`;
}
/** How a receiver checks a message (also the example in the documentation). */
export function verifyWebhookSignature(body: string, header: string | null | undefined, secret: string, nowMs: number, toleranceSeconds = 300) {
  const match = /^t=(\d{1,12}),v1=([a-f0-9]{64})$/.exec(header ?? "");
  if (!match || !secret) return false;
  if (Math.abs(nowMs / 1000 - Number(match[1])) > toleranceSeconds) return false;
  const expected = createHmac("sha256", secret).update(`${match[1]}.${body}`, "utf8").digest();
  return timingSafeEqual(expected, Buffer.from(match[2], "hex"));
}
