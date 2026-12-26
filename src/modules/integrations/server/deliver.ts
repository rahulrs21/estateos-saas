import "server-only";

import { getAppOrigin } from "@/modules/auth/server/config";
import { openSecret } from "@/modules/inbox/vault";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { keyRefusal, webhookSignature, vaultBinding } from "../keys";
import { deliveryErrorLabel, isWebhookEvent, nextAttemptAt, shareOut, switchOffReason, type AttemptOutcome, type DueDelivery } from "../model";
import { webhookMessage } from "../present";
import { sendWebhook } from "../send";
import { asServer, eventRows, sdk } from "./data";

/*
 * The worker's share of outgoing webhooks (docs/PUBLIC_API.md#delivery): copies new events into the delivery queue,
 * then sends what is due. It is separate from the workflow engine, so a slow or broken address never delays a workflow.
 */

const QUEUE_BATCH = 500, DUE_BATCH = 200, CONCURRENT_ENDPOINTS = 8;
/** No new delivery is started after this, so a tick ends before the next one begins. */
const TICK_BUDGET_MS = 35_000;
const LEASE_MS = 2 * 60_000;
const DAY_MS = 86_400_000;

type Due = DueDelivery;
const log = (event: string, facts: Record<string, unknown>) => console.info(JSON.stringify({ event: `webhooks.${event}`, ...facts }));

/** Prepares and sends one claimed delivery. `final` marks failures that another attempt cannot fix and that say nothing about the address. */
async function attempt(row: Due): Promise<{ outcome: AttemptOutcome; final: boolean; endpoint: { id: string; url: string; failingSince: string | null } | null }> {
  const { delivery } = await asServer("WebhookDeliveryContext", dc => sdk.webhookDeliveryContext(dc, { organizationId: row.organizationId, id: row.id }));
  const failed = (errorCode: string) => ({ outcome: { delivered: false as const, status: null, errorCode }, final: true, endpoint: null });
  if (!delivery || delivery.endpoint.status !== "ACTIVE") return failed("ENDPOINT_OFF");
  const { endpoint } = delivery;
  if (endpoint.apiKey && keyRefusal({ scopes: [], ...endpoint.apiKey }, Date.now())) return failed("KEY_UNAVAILABLE");
  if (!isWebhookEvent(delivery.eventType) || !delivery.targetId) return failed("RECORD_UNAVAILABLE");
  let secret: string;
  try { secret = openSecret(endpoint.secretCiphertext, endpoint.secretKeyId, vaultBinding(row.organizationId, canonicalUuid(endpoint.id))); }
  catch { return failed("SECRET_UNAVAILABLE"); }
  // Read as the member the address acts for: nothing comes back once they are no longer an owner or administrator.
  const [record] = await eventRows(row.organizationId, endpoint.createdByUid, delivery.eventType, { id: canonicalUuid(delivery.targetId) });
  if (!record) return failed("RECORD_UNAVAILABLE");
  const body = JSON.stringify(webhookMessage({ id: canonicalUuid(delivery.eventId), type: delivery.eventType, createdAt: delivery.eventAt, payload: delivery.payload }, record, getAppOrigin()));
  const outcome = await sendWebhook(endpoint.url, body, { "EstateOS-Signature": webhookSignature(body, secret, Date.now()), "EstateOS-Event": delivery.eventType, "EstateOS-Delivery": row.id });
  return { outcome, final: false, endpoint: { id: canonicalUuid(endpoint.id), url: endpoint.url, failingSince: endpoint.failingSince ?? null } };
}

async function deliverOne(row: Due): Promise<"delivered" | "failed" | "skipped"> {
  const { organizationId, id } = row;
  const started = Date.now();
  const { claimed } = await asServer("ClaimWebhookDelivery", dc => sdk.claimWebhookDelivery(dc, {
    organizationId, id, expectedAttempts: row.attempts, now: new Date(started).toISOString(), leaseUntil: new Date(started + LEASE_MS).toISOString(),
  }));
  if (!claimed) return "skipped";
  const number = row.attempts + 1;
  const { outcome, final, endpoint } = await attempt(row).catch(error => {
    console.error(JSON.stringify({ event: "webhooks.prepare_failed", name: error instanceof Error ? error.name : typeof error }));
    return { outcome: { delivered: false as const, status: null, errorCode: "INTERNAL" }, final: false, endpoint: null };
  });
  const now = Date.now();
  const retryAt = outcome.delivered || final ? null : nextAttemptAt(number, now);
  await asServer("FinishWebhookDelivery", dc => sdk.finishWebhookDelivery(dc, {
    organizationId, id, attempt: number, status: outcome.delivered ? sdk.WebhookDeliveryStatus.DELIVERED : retryAt ? sdk.WebhookDeliveryStatus.PENDING : sdk.WebhookDeliveryStatus.FAILED,
    responseStatus: outcome.status, errorCode: outcome.delivered ? null : outcome.errorCode, nextAttemptAt: retryAt ?? new Date(now).toISOString(), deliveredAt: outcome.delivered ? new Date(now).toISOString() : null,
  }));
  if (endpoint) {
    if (outcome.delivered) await asServer("MarkWebhookEndpointDelivered", dc => sdk.markWebhookEndpointDelivered(dc, { organizationId, id: endpoint.id }));
    else {
      const reason = switchOffReason(outcome, endpoint.failingSince, now);
      if (reason) {
        const host = new URL(endpoint.url).hostname;
        // Already switched off by another delivery of the same address: nothing more to do.
        await asServer("SwitchOffWebhookEndpoint", dc => sdk.switchOffWebhookEndpoint(dc, {
          organizationId, id: endpoint.id, reason, errorCode: outcome.errorCode, title: "A webhook was switched off",
          body: `${host}: ${deliveryErrorLabel(outcome.errorCode)}. See Settings, Integrations.`.slice(0, 500),
        })).catch(() => undefined);
      } else await asServer("MarkWebhookEndpointFailing", dc => sdk.markWebhookEndpointFailing(dc, { organizationId, id: endpoint.id, failingSince: endpoint.failingSince ?? new Date(now).toISOString(), errorCode: outcome.errorCode }));
    }
  }
  if (!outcome.delivered) log("attempt_failed", { organizationId, deliveryId: id, attempt: number, errorCode: outcome.errorCode });
  return outcome.delivered ? "delivered" : "failed";
}

export async function runWebhookTick() {
  const started = Date.now();
  const counts = { queued: 0, delivered: 0, failed: 0 };
  await asServer("PurgeIntegrationHistory", dc => sdk.purgeIntegrationHistory(dc, { deliveriesBefore: new Date(started - 30 * DAY_MS).toISOString(), requestsBefore: new Date(started - 2 * DAY_MS).toISOString() }));
  counts.queued = Number((await asServer("QueueWebhookDeliveries", dc => sdk.queueWebhookDeliveries(dc, { limit: QUEUE_BATCH }))).queued ?? 0);
  const due = (await asServer("DueWebhookDeliveries", dc => sdk.dueWebhookDeliveries(dc, { now: new Date().toISOString(), limit: DUE_BATCH }))).deliveries
    .map(row => ({ organizationId: canonicalUuid(row.organizationId), id: canonicalUuid(row.id), endpointId: canonicalUuid(row.endpointId), attempts: row.attempts }));
  const lanes = shareOut(due);
  const workers = Array.from({ length: Math.min(CONCURRENT_ENDPOINTS, lanes.length) }, async () => {
    for (let lane = lanes.shift(); lane; lane = lanes.shift()) for (const row of lane) {
      if (Date.now() - started > TICK_BUDGET_MS) return;
      const result = await deliverOne(row).catch(error => {
        console.error(JSON.stringify({ event: "webhooks.delivery_error", name: error instanceof Error ? error.name : typeof error }));
        return "failed" as const;
      });
      if (result !== "skipped") counts[result] += 1;
    }
  });
  await Promise.all(workers);
  return counts;
}
