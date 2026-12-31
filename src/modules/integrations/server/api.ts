import "server-only";

import { connection } from "next/server";
import type { z } from "zod";
import * as exampleSdk from "@dataconnect/admin-generated";
import { parseWorkspaceJsonRequest } from "@/lib/http/request-policy";
import { enforceRateLimit, requestClientIp } from "@/lib/rate-limit/server";
import { getAppOrigin } from "@/modules/auth/server/config";
import { executorContext, ExecutorUnavailableError } from "@/modules/automations/server/data";
import { matchSingleContact, planAutoAssignment } from "@/modules/lead-capture/server/intake";
import { campaignKey, inferPlatform } from "@/modules/lead-capture/attribution";
import { normalizePhone } from "@/modules/leads/normalization";
import { mapWorkspaceDataError, WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { keyRefusal, missingScopes, presentedKeyHash, sha256 } from "../keys";
import { eventScope, isApiScope, isWebhookEvent, WEBHOOK_EVENTS, type ApiScope, type WebhookEvent } from "../model";
import { contactRecord, dealRecord, leadRecord, listingRecord, pageOf, webhookMessage } from "../present";
import { apiIdSchema, apiNoteSchema, apiWebhookSchema, createApiLeadSchema, firstProblem, idempotencyKeySchema, listContactsSchema, listDealsSchema, listLeadsSchema, listListingsSchema, type CreateApiLead } from "../validation";
import { asServer, eventRows, isDuplicate, rowsOf, sdk, serverDataConnect } from "./data";
import { addWebhookEndpoint } from "./settings";

/*
 * The public API, version 1 (docs/PUBLIC_API.md). Authenticated only by an API key in the Authorization header: no
 * cookie or app session works here, and a key works nowhere else. The company and the member it acts for come from the
 * key, never from the request. The key, its expiry and its creator's role are read from the database on every request.
 */

const KEY_LIMIT = { scope: "api.v1.key", limit: 120, windowSeconds: 60 };
const COMPANY_LIMIT = { scope: "api.v1.company", limit: 300, windowSeconds: 60 };
/** Only refused keys count per network address: Zapier calls for every customer from shared addresses. */
const REFUSED_LIMIT = { scope: "api.v1.refused.ip", limit: 30, windowSeconds: 60 };
const TOUCH_EVERY_MS = 60_000;

export interface ApiContext { organizationId: string; organizationName: string; actorUid: string; key: { id: string; name: string; scopes: ApiScope[] } }

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers } });
function errorResponse(endpoint: string, error: unknown) {
  if (!(error instanceof WorkspaceError)) console.error(JSON.stringify({ event: "api.v1.unexpected_error", endpoint, name: error instanceof Error ? error.name : typeof error }));
  const safe = mapWorkspaceDataError(error);
  return json({ error: { code: safe.code, message: safe.message } }, safe.status, {
    ...(safe.retryAfterSeconds ? { "Retry-After": String(Math.ceil(safe.retryAfterSeconds)) } : {}), ...(safe.status === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
  });
}

async function authenticate(request: Request): Promise<ApiContext> {
  const refuse = async (message: string): Promise<never> => {
    const ip = requestClientIp(request);
    if (ip) await enforceRateLimit([{ rule: REFUSED_LIMIT, subject: ip }], "Too many requests without a valid API key. Try again in a minute.");
    throw new WorkspaceError("INVALID_API_KEY", 401, message);
  };
  const hash = presentedKeyHash(request.headers.get("authorization"));
  if (!hash) return refuse("Send a valid EstateOS API key as \"Authorization: Bearer eos_...\".");
  const { key } = await asServer("ApiKeyByHash", dc => sdk.apiKeyByHash(dc, { keyHash: hash }));
  const refusal = keyRefusal(key, Date.now());
  if (!key || refusal) return refuse(refusal === "REVOKED" ? "This API key was revoked." : refusal === "EXPIRED" ? "This API key has expired." : "This API key is not valid.");
  const organizationId = canonicalUuid(key.organizationId), id = canonicalUuid(key.id);
  const { membership } = await asServer("ApiKeyCreator", dc => sdk.apiKeyCreator(dc, { organizationId, uid: key.createdByUid }));
  if (!membership) return refuse("This API key no longer works because the person who created it is not an active owner or administrator.");
  await enforceRateLimit([{ rule: KEY_LIMIT, subject: id }, { rule: COMPANY_LIMIT, subject: organizationId }], "Too many requests. Try again shortly.");
  if (!key.lastUsedAt || Date.now() - Date.parse(key.lastUsedAt) > TOUCH_EVERY_MS) await asServer("TouchApiKey", dc => sdk.touchApiKey(dc, { organizationId, id })).catch(() => undefined);
  return { organizationId, organizationName: key.organization.name, actorUid: key.createdByUid, key: { id, name: key.name, scopes: key.scopes.filter(isApiScope) } };
}
function requireScopes(context: ApiContext, ...scopes: ApiScope[]) {
  const missing = missingScopes(context.key, scopes);
  if (missing.length) throw new WorkspaceError("MISSING_PERMISSION", 403, `This API key does not have the permission ${missing.join(", ")}.`);
}

interface Answer { body: unknown; status?: number; headers?: Record<string, string> }
async function respond(request: Request, endpoint: string, work: (context: ApiContext) => Promise<Answer>) {
  await connection();
  try { const answer = await work(await authenticate(request)); return json(answer.body, answer.status, answer.headers); }
  catch (error) { return errorResponse(endpoint, error); }
}
function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new WorkspaceError("VALIDATION_ERROR", 400, firstProblem(result.error));
  return result.data;
}
function query(request: Request) {
  const input: Record<string, string> = {};
  for (const [name, value] of new URL(request.url).searchParams) {
    if (name in input) throw new WorkspaceError("VALIDATION_ERROR", 400, `${name.slice(0, 60)}: send each filter once.`);
    input[name] = value;
  }
  return input;
}
function identifier(value: string) {
  const id = apiIdSchema.safeParse(value);
  if (!id.success) throw new WorkspaceError("NOT_FOUND", 404, "This record was not found.");
  return id.data;
}
const before = (cursor?: { at: string; id: string }) => ({ beforeAt: cursor?.at ?? null, beforeId: cursor?.id ?? null });
const reader = (context: ApiContext) => ({ organizationId: context.organizationId, actorUid: context.actorUid });

export const meResponse = (request: Request) => respond(request, "me", async context => ({
  body: { data: { company: { id: context.organizationId, name: context.organizationName }, key: { name: context.key.name, permissions: context.key.scopes } } },
}));

export const listLeadsResponse = (request: Request) => respond(request, "leads.list", async context => {
  requireScopes(context, "leads:read");
  const input = parse(listLeadsSchema, query(request));
  const rows = rowsOf((await asServer("ApiLeads", dc => sdk.apiLeads(dc, { ...reader(context), ...before(input.cursor), email: input.email ?? null, phone: input.phone ?? null, status: input.status ?? null, limit: input.limit + 1 }))).leads);
  const page = pageOf(rows, input.limit), origin = getAppOrigin();
  return { body: { data: page.items.map(row => leadRecord(row, origin)), nextCursor: page.nextCursor } };
});
async function readLead(context: ApiContext, leadId: string) {
  const [row] = await eventRows(context.organizationId, context.actorUid, "lead.created", { id: leadId });
  if (!row) throw new WorkspaceError("NOT_FOUND", 404, "This lead was not found.");
  return leadRecord(row, getAppOrigin());
}
export const getLeadResponse = (request: Request, id: string) => respond(request, "leads.get", async context => {
  requireScopes(context, "leads:read");
  return { body: { data: await readLead(context, identifier(id)) } };
});
export const listContactsResponse = (request: Request) => respond(request, "contacts.list", async context => {
  requireScopes(context, "contacts:read");
  const input = parse(listContactsSchema, query(request));
  const rows = rowsOf((await asServer("ApiContacts", dc => sdk.apiContacts(dc, { ...reader(context), ...before(input.cursor), email: input.email ?? null, phone: input.phone ?? null, limit: input.limit + 1 }))).contacts);
  const page = pageOf(rows, input.limit), origin = getAppOrigin();
  return { body: { data: page.items.map(row => contactRecord(row, origin)), nextCursor: page.nextCursor } };
});
export const listListingsResponse = (request: Request) => respond(request, "listings.list", async context => {
  requireScopes(context, "inventory:read");
  const input = parse(listListingsSchema, query(request));
  const rows = rowsOf((await asServer("ApiListings", dc => sdk.apiListings(dc, { ...reader(context), ...before(input.cursor), status: input.status ?? null, limit: input.limit + 1 }))).listings);
  const page = pageOf(rows, input.limit), origin = getAppOrigin();
  return { body: { data: page.items.map(row => listingRecord(row, origin)), nextCursor: page.nextCursor } };
});

/** Reading only: a deal reserves a property and needs an administrator to win it, so that stays with people (docs/DEALS_PLAN.md, D4.2). */
export const listDealsResponse = (request: Request) => respond(request, "deals.list", async context => {
  requireScopes(context, "deals:read");
  const input = parse(listDealsSchema, query(request));
  const rows = rowsOf((await asServer("ApiDeals", dc => sdk.apiDeals(dc, { ...reader(context), ...before(input.cursor), status: input.status ?? null, type: input.type ?? null, limit: input.limit + 1 }))).deals);
  const page = pageOf(rows, input.limit), origin = getAppOrigin();
  return { body: { data: page.items.map(row => dealRecord(row, origin)), nextCursor: page.nextCursor } };
});
export const getDealResponse = (request: Request, id: string) => respond(request, "deals.get", async context => {
  requireScopes(context, "deals:read");
  const [row] = await eventRows(context.organizationId, context.actorUid, "deal.created", { id: identifier(id) });
  if (!row) throw new WorkspaceError("NOT_FOUND", 404, "This deal was not found.");
  return { body: { data: dealRecord(row, getAppOrigin()) } };
});

// ---------------------------------------------------------------- Creating leads and notes

/** The company's "Connected apps (API)" lead source, made the first time an app adds a lead. */
async function apiSourceId(organizationId: string) {
  const find = async () => (await asServer("ApiLeadSource", dc => sdk.apiLeadSource(dc, { organizationId }))).source?.id;
  const known = await find();
  if (known) return canonicalUuid(known);
  // Two first leads at once: the other one registered it.
  try { await sdk.registerApiLeadSource(serverDataConnect(), { organizationId }); } catch (error) { if (!isDuplicate(error)) throw mapWorkspaceDataError(error); }
  const created = await find();
  if (!created) throw new WorkspaceError("LEAD_SOURCE_UNAVAILABLE", 503, "The lead could not be saved. Try again.", 5);
  return canonicalUuid(created);
}

async function createLead(context: ApiContext, input: CreateApiLead, idempotency: { keyHash: string; requestHash: string } | null): Promise<{ id: string; repeated: boolean }> {
  const { organizationId } = context, apiKeyId = context.key.id;
  const earlier = async () => {
    if (!idempotency) return null;
    const { request } = await asServer("FindApiIdempotencyKey", dc => sdk.findApiIdempotencyKey(dc, { organizationId, apiKeyId, keyHash: idempotency.keyHash }));
    if (!request) return null;
    if (request.requestHash !== idempotency.requestHash) throw new WorkspaceError("IDEMPOTENCY_KEY_REUSED", 409, "This Idempotency-Key was already used for a different lead.");
    return { id: canonicalUuid(request.leadId), repeated: true };
  };
  const repeated = await earlier();
  if (repeated) return repeated;

  const sourceId = await apiSourceId(organizationId);
  const phone = normalizePhone(input.phone), email = input.email ?? null;
  const dc = serverDataConnect();
  let failure: unknown = null;
  // Retries cover a round-robin change or a contact added at the same moment; the transaction re-checks both.
  for (let round = 0; round < 3; round += 1) {
    try {
      const contactId = await matchSingleContact(dc, organizationId, email, phone.normalizedPhone);
      const plan = await planAutoAssignment(dc, organizationId, { branchId: null, projectId: null });
      const result = await sdk.captureApiLead(dc, {
        organizationId, apiKeyId, sourceId, sourceLabel: input.source || context.key.name, fullName: input.fullName, email, phone: phone.phone, normalizedEmail: email, normalizedPhone: phone.normalizedPhone,
        contactId, hasExistingContact: Boolean(contactId), propertyInterest: input.propertyInterest ?? null, preferredLocation: input.preferredLocation ?? null, propertyType: input.propertyType ?? null,
        // Omitted (not null) when unknown, so the column default applies.
        ...(input.transactionType ? { transactionType: sdk.TransactionType[input.transactionType] } : {}),
        budgetMin: input.budgetMin ?? null, budgetMax: input.budgetMax ?? null, currency: "AED", bedroomPreference: input.bedrooms ?? null, note: input.note ?? null, hasNote: Boolean(input.note),
        ...plan, hasAutoAssignment: plan.assignedMembershipId !== null,
        platform: inferPlatform({ utmSource: input.utmSource }), utmSource: input.utmSource ?? null, utmMedium: input.utmMedium ?? null, utmCampaign: input.utmCampaign ?? null,
        utmContent: input.utmContent ?? null, utmTerm: input.utmTerm ?? null, campaignKey: campaignKey(input.utmCampaign),
        hasIdempotencyKey: idempotency !== null, ...(idempotency ? { idempotencyKeyHash: idempotency.keyHash, requestHash: idempotency.requestHash } : {}),
      });
      return { id: canonicalUuid(result.data.lead.id), repeated: false };
    } catch (error) {
      failure = error;
      // The same key at the same moment, or a lost answer that hides a saved lead.
      const saved = await earlier();
      if (saved) return saved;
      // Without a key, only failures that certainly saved nothing are tried again.
      if (!/\b(?:DISTRIBUTION_RULE_CHANGED|DISTRIBUTION_CURSOR_CHANGED|CONTACT_MATCH_CHANGED)\b/.test(error instanceof Error ? error.message : "")) break;
    }
  }
  throw mapWorkspaceDataError(failure);
}

export const createLeadResponse = (request: Request) => respond(request, "leads.create", async context => {
  requireScopes(context, "leads:write");
  const header = request.headers.get("idempotency-key");
  const idempotencyKey = header === null ? null : parse(idempotencyKeySchema, header);
  const input = parse(createApiLeadSchema, await parseWorkspaceJsonRequest(request));
  const lead = await createLead(context, input, idempotencyKey ? { keyHash: sha256(idempotencyKey), requestHash: sha256(JSON.stringify(input)) } : null);
  // A key that may only add leads gets the new lead's ID and link, never a stored record.
  const data = context.key.scopes.includes("leads:read") ? await readLead(context, lead.id) : { id: lead.id, url: `${getAppOrigin()}/leads/${lead.id}` };
  return { body: { data }, status: lead.repeated ? 200 : 201, ...(lead.repeated ? { headers: { "Idempotent-Replayed": "true" } } : {}) };
});

export const addNoteResponse = (request: Request, id: string) => respond(request, "leads.note", async context => {
  requireScopes(context, "leads:write");
  const leadId = identifier(id);
  const { note } = parse(apiNoteSchema, await parseWorkspaceJsonRequest(request));
  try {
    // The same operation the app uses, run as the key's creator, so its own checks and history apply.
    const member = await executorContext(context.organizationId, context.actorUid);
    await exampleSdk.addLeadNote(member.request.dc, { organizationId: context.organizationId, leadId, note }, member.request.options);
  } catch (error) {
    if (error instanceof ExecutorUnavailableError) throw new WorkspaceError("INVALID_API_KEY", 401, "This API key no longer works because the person who created it is not an active owner or administrator.");
    if (error instanceof Error && error.message.includes("LEAD_NOT_FOUND_OR_FORBIDDEN")) throw new WorkspaceError("NOT_FOUND", 404, "This lead was not found.");
    throw error;
  }
  return { body: { data: { leadId, added: true } }, status: 201 };
});

// ---------------------------------------------------------------- Webhook subscriptions (REST hooks)

export const subscribeResponse = (request: Request) => respond(request, "webhooks.create", async context => {
  const input = parse(apiWebhookSchema, await parseWorkspaceJsonRequest(request));
  requireScopes(context, "webhooks:manage", eventScope(input.event));
  const endpoint = await addWebhookEndpoint({ organizationId: context.organizationId, actorUid: context.actorUid, apiKeyId: context.key.id, name: input.name || context.key.name, url: input.url, events: [input.event] });
  return { body: { data: { id: endpoint.id, url: endpoint.url, event: input.event, secret: endpoint.secret } }, status: 201 };
});
export const unsubscribeResponse = (request: Request, id: string) => respond(request, "webhooks.delete", async context => {
  requireScopes(context, "webhooks:manage");
  const endpointId = identifier(id);
  await asServer("DeleteWebhookEndpoint", dc => sdk.deleteWebhookEndpoint(dc, { organizationId: context.organizationId, id: endpointId, actorUid: context.actorUid, apiKeyId: context.key.id }));
  return { body: { data: { id: endpointId, deleted: true } } };
});
/** Up to three messages built from the company's newest records, in exactly the shape a webhook sends. */
export const samplesResponse = (request: Request, name: string) => respond(request, "webhooks.samples", async context => {
  if (!isWebhookEvent(name)) throw new WorkspaceError("NOT_FOUND", 404, `Unknown event. Use one of: ${WEBHOOK_EVENTS.join(", ")}.`);
  const event: WebhookEvent = name;
  requireScopes(context, "webhooks:manage", eventScope(event));
  const rows = await eventRows(context.organizationId, context.actorUid, event, { newest: 3 }), origin = getAppOrigin();
  const now = new Date().toISOString();
  return { body: { data: rows.map(row => webhookMessage({ id: String(row.id), type: event, createdAt: String(row.created_at ?? now),
    payload: event.endsWith("status_changed") ? { previousStatus: row.status, status: row.status }
      : event.startsWith("deal.") && event !== "deal.created" ? { previousStatus: row.status, status: row.status, previousStage: row.stage, stage: row.stage } : null }, row, origin)) } };
});
