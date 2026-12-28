import "server-only";

import { randomUUID } from "node:crypto";
import { sealSecret, vaultConfigured } from "@/modules/inbox/vault";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { checkWebhookUrl } from "../address";
import { generateApiKey, generateSigningSecret, vaultBinding } from "../keys";
import { integrationApps, isApiScope, isWebhookEvent, type ApiScope, type IntegrationApp, type WebhookEvent } from "../model";
import { resolvePublic } from "../send";
import { apiIdSchema, createKeySchema, createWebhookSchema, firstProblem, webhookStatusSchema } from "../validation";
import { asServer, requireAdministrator, sdk, type Context } from "./data";

/* Settings → Integrations (docs/INTEGRATIONS_PLAN.md#8a-foundation): the overview, API keys and webhook addresses. OWNER or ADMIN only. */

export type KeyState = "ACTIVE" | "EXPIRED" | "REVOKED" | "CREATOR_INACTIVE";
export interface ApiKeyView { id: string; name: string; prefix: string; scopes: ApiScope[]; state: KeyState; expiresAt: string | null; lastUsedAt: string | null; createdAt: string; createdBy: string }
export interface WebhookView {
  id: string; name: string; url: string; events: WebhookEvent[]; on: boolean; offReason: string | null; app: string | null; creatorActive: boolean;
  lastDeliveredAt: string | null; failingSince: string | null; lastErrorCode: string | null; createdAt: string; createdBy: string;
}
export interface IntegrationsView { apps: IntegrationApp[]; keys: ApiKeyView[]; webhooks: WebhookView[]; webhooksReady: boolean }

function parse<T>(schema: { safeParse(value: unknown): { success: true; data: T } | { success: false; error: Parameters<typeof firstProblem>[0] } }, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new WorkspaceError("VALIDATION_ERROR", 400, result.error.issues[0].message);
  return result.data;
}
function recordId(value: string) {
  const id = apiIdSchema.safeParse(value);
  if (!id.success) throw new WorkspaceError("NOT_FOUND", 404, "This record was not found.");
  return id.data;
}

export async function integrationsOverview(context: Context): Promise<IntegrationsView> {
  requireAdministrator(context);
  const data = await asServer("IntegrationsOverview", dc => sdk.integrationsOverview(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid }));
  const administrators = new Set(data.administrators.map(row => row.userProfileUid));
  const now = Date.now();
  const keyState = (key: (typeof data.apiKeys)[number]): KeyState => key.revokedAt ? "REVOKED" : key.expiresAt && Date.parse(key.expiresAt) <= now ? "EXPIRED"
    : administrators.has(key.createdByUid) ? "ACTIVE" : "CREATOR_INACTIVE";
  return {
    apps: integrationApps({ ...data, keys: data.apiKeys.map(key => ({ name: key.name, working: keyState(key) === "ACTIVE", lastUsedAt: key.lastUsedAt ?? null })) }),
    keys: data.apiKeys.map(key => ({
      id: canonicalUuid(key.id), name: key.name, prefix: key.prefix, scopes: key.scopes.filter(isApiScope), state: keyState(key), expiresAt: key.expiresAt ?? null,
      lastUsedAt: key.lastUsedAt ?? null, createdAt: key.createdAt, createdBy: key.createdBy.displayName,
    })),
    webhooks: data.webhooks.map(row => ({
      id: canonicalUuid(row.id), name: row.name, url: row.url, events: row.events.filter(isWebhookEvent), on: row.status === "ACTIVE", offReason: row.offReason ?? null,
      app: row.apiKey?.name ?? null, creatorActive: administrators.has(row.createdByUid), lastDeliveredAt: row.lastDeliveredAt ?? null, failingSince: row.failingSince ?? null,
      lastErrorCode: row.lastErrorCode ?? null, createdAt: row.createdAt, createdBy: row.createdBy.displayName,
    })),
    webhooksReady: vaultConfigured(),
  };
}

/** Creates a key. The answer is the only time the key itself is shown. */
export async function createApiKey(context: Context, body: unknown) {
  requireAdministrator(context);
  const input = parse(createKeySchema, body);
  const { key, prefix, keyHash } = generateApiKey();
  const id = randomUUID();
  await asServer("CreateApiKey", dc => sdk.createApiKey(dc, {
    organizationId: context.organizationId, id, actorUid: context.request.user.uid, name: input.name, prefix, keyHash, scopes: input.scopes,
    expiresAt: input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString() : null,
  }));
  return { id, key };
}
export async function revokeApiKey(context: Context, id: string) {
  requireAdministrator(context);
  await asServer("RevokeApiKey", dc => sdk.revokeApiKey(dc, { organizationId: context.organizationId, id: recordId(id), actorUid: context.request.user.uid }));
  return { revoked: true };
}

export interface NewEndpoint { organizationId: string; actorUid: string; apiKeyId: string | null; name: string; url: string; events: WebhookEvent[] }
/** Adds an address after checking that it is public. The answer is the only time its signing secret is shown. */
export async function addWebhookEndpoint(input: NewEndpoint) {
  if (!vaultConfigured()) throw new WorkspaceError("WEBHOOKS_NOT_CONFIGURED", 503, "Webhooks are not set up on this server yet.");
  const checked = checkWebhookUrl(input.url);
  if (!checked.ok) throw new WorkspaceError("VALIDATION_ERROR", 400, checked.message);
  const resolved = await resolvePublic(checked.url.hostname);
  if (!resolved.ok) throw new WorkspaceError("VALIDATION_ERROR", 400, resolved.errorCode === "DNS" ? "This address could not be found. Check its spelling." : "This address points to a private network, which is not allowed.");
  const id = randomUUID();
  const secret = generateSigningSecret();
  const sealed = sealSecret(secret, vaultBinding(input.organizationId, id));
  await asServer("CreateWebhookEndpoint", dc => sdk.createWebhookEndpoint(dc, {
    organizationId: input.organizationId, id, actorUid: input.actorUid, apiKeyId: input.apiKeyId, name: input.name, url: checked.url.toString(), events: input.events,
    secretCiphertext: sealed.ciphertext, secretKeyId: sealed.keyId, host: checked.url.hostname,
  }));
  return { id, url: checked.url.toString(), secret };
}
export async function createWebhook(context: Context, body: unknown) {
  requireAdministrator(context);
  const input = parse(createWebhookSchema, body);
  return addWebhookEndpoint({ organizationId: context.organizationId, actorUid: context.request.user.uid, apiKeyId: null, ...input });
}
export async function setWebhookStatus(context: Context, id: string, body: unknown) {
  requireAdministrator(context);
  const { on } = parse(webhookStatusSchema, body);
  await asServer("SetWebhookEndpointStatus", dc => sdk.setWebhookEndpointStatus(dc, {
    organizationId: context.organizationId, id: recordId(id), actorUid: context.request.user.uid, status: on ? sdk.WebhookEndpointStatus.ACTIVE : sdk.WebhookEndpointStatus.OFF, turnOn: on,
  }));
  return { on };
}
export async function deleteWebhook(context: Context, id: string) {
  requireAdministrator(context);
  await asServer("DeleteWebhookEndpoint", dc => sdk.deleteWebhookEndpoint(dc, { organizationId: context.organizationId, id: recordId(id), actorUid: context.request.user.uid, apiKeyId: null }));
  return { deleted: true };
}

export interface DeliveryView { id: string; event: string; eventAt: string; status: string; attempts: number; nextAttemptAt: string | null; errorCode: string | null; deliveredAt: string | null }
export async function webhookDeliveries(context: Context, id: string): Promise<{ deliveries: DeliveryView[] }> {
  requireAdministrator(context);
  const data = await asServer("WebhookDeliveries", dc => sdk.webhookDeliveries(dc, { organizationId: context.organizationId, endpointId: recordId(id), actorUid: context.request.user.uid }));
  return { deliveries: data.deliveries.map(row => ({
    id: canonicalUuid(row.id), event: row.eventType, eventAt: row.eventAt, status: row.status, attempts: row.attempts, nextAttemptAt: row.status === "PENDING" ? row.nextAttemptAt : null,
    errorCode: row.errorCode ?? null, deliveredAt: row.deliveredAt ?? null,
  })) };
}
export async function resendDelivery(context: Context, id: string) {
  requireAdministrator(context);
  await asServer("ResendWebhookDelivery", dc => sdk.resendWebhookDelivery(dc, { organizationId: context.organizationId, id: recordId(id), actorUid: context.request.user.uid }));
  return { queued: true };
}
