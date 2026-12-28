import "server-only";

import { read, write } from "@/modules/communications/server/http";
import { createApiKey, createWebhook, deleteWebhook, integrationsOverview, resendDelivery, revokeApiKey, setWebhookStatus, webhookDeliveries } from "./settings";

/*
 * Settings → Integrations endpoints. Reads need a verified session; changes also need same-origin, the CSRF token and
 * the company header matching the session's company. OWNER or ADMIN only (settings.ts and each database operation).
 */
export const overviewResponse = (request: Request) => read(request, "integrations.overview", context => integrationsOverview(context));
export const createKeyResponse = (request: Request) => write(request, "integrations.key.create", createApiKey, 201);
export const revokeKeyResponse = (request: Request, id: string) => write(request, "integrations.key.revoke", context => revokeApiKey(context, id));
export const createWebhookResponse = (request: Request) => write(request, "integrations.webhook.create", createWebhook, 201);
export const webhookStatusResponse = (request: Request, id: string) => write(request, "integrations.webhook.status", (context, body) => setWebhookStatus(context, id, body));
export const deleteWebhookResponse = (request: Request, id: string) => write(request, "integrations.webhook.delete", context => deleteWebhook(context, id));
export const deliveriesResponse = (request: Request, id: string) => read(request, "integrations.webhook.deliveries", context => webhookDeliveries(context, id));
export const resendResponse = (request: Request, id: string) => write(request, "integrations.webhook.resend", context => resendDelivery(context, id));
