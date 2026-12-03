import "server-only";

import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import * as sdk from "@dataconnect/admin-generated";
import { stableUuid } from "@/modules/automations/ids";
import { getAppOrigin } from "@/modules/auth/server/config";
import { asServer, isAdministrator, type Context } from "@/modules/communications/server/data";
import { pkceChallenge } from "@/modules/inbox/oauth-state";
import { endpoints, googleClient } from "@/modules/inbox/server/google";
import { openSecret, sealSecret, vaultConfigured, type VaultBinding } from "@/modules/inbox/vault";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import {
  CLIENTS_QUERY, CUSTOMER_QUERY, GOOGLE_ADS_SCOPE, explainGoogleAdsRefusal, googleAdsErrorCode, GOOGLE_FINAL_URL_SUFFIX, MAX_GOOGLE_CHOICES, formatCustomerId, googleCampaigns, nextPageToken, parseAccessibleCustomers, parseClients,
  parseCustomer, parseSpend, spendQuery, type GoogleAdsAccount,
} from "../google-ads";
import { accountToday, campaignDays, syncWindow, SYNC_EVERY_MS, type InsightRow } from "../meta-insights";

/*
 * Phase 7F.4a: Google Ads accounts (docs/CAMPAIGNS_PLAN.md#7f4-google-ads-and-tiktok-spend-plan-2026-11-30). An OWNER
 * or ADMIN signs in with Google (EstateOS's existing Google sign-in client, asking only for the Google Ads scope) and
 * chooses which of the accounts they can open to connect; EstateOS reads each account's daily cost per campaign and
 * never changes anything in Google Ads. The return from Google is trusted only through a sealed, single-use, 10-minute
 * state cookie bound to the member and company, with PKCE. The grant waits for the choice in a second sealed cookie
 * (never in the page), and the refresh token is then encrypted for each account row (purpose "google-ads-token").
 * Since September 2026 the Google Ads API needs no developer token: access belongs to the Cloud project of the client.
 */

const COOKIE_PATH = "/api/campaigns/google";
const STATE_TTL_MS = 10 * 60_000;
const secure = () => process.env.NODE_ENV === "production";
const stateCookie = () => secure() ? "__Secure-estateos_google_ads_oauth" : "estateos_google_ads_oauth";
const grantCookie = () => secure() ? "__Secure-estateos_google_ads_grant" : "estateos_google_ads_grant";
const STATE_BINDING = { purpose: "google-ads-oauth-state", organizationId: "-", recordId: "-" };
const GRANT_BINDING = { purpose: "google-ads-pending-grant", organizationId: "-", recordId: "-" };
const tokenBinding = (organizationId: string, id: string): VaultBinding => ({ purpose: "google-ads-token", organizationId: canonicalUuid(organizationId), recordId: canonicalUuid(id) });
const MAX_PAGES = 20;
const TIMEOUT_MS = 20_000;
const log = (event: string, detail: Record<string, unknown>) => console.warn(JSON.stringify({ event: `campaigns.google.${event}`, ...detail }));

export const googleAdsRedirectUri = () => `${getAppOrigin()}${COOKIE_PATH}/callback`;
const apiVersion = () => { const value = process.env.GOOGLE_ADS_API_VERSION?.trim(); return value && /^v\d{2,3}$/.test(value) ? value : "v26"; };
/** The Google Ads API origin. Tests may point it at a local fake server; nothing else is accepted. */
function apiBase() {
  const override = process.env.GOOGLE_ADS_API_BASE?.trim();
  if (override && process.env.NODE_ENV !== "production" && /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(override)) return override;
  return "https://googleads.googleapis.com";
}

/**
 * The sign-in client for Google Ads. Google grants Google Ads API access to the Cloud project that owns the client, so
 * Google Ads may have its own client (GOOGLE_ADS_CLIENT_ID / GOOGLE_ADS_CLIENT_SECRET) in the project that has that
 * access; without one, the Gmail client is used. Both come from the server environment, never from the browser.
 */
export function googleAdsClient() {
  const id = process.env.GOOGLE_ADS_CLIENT_ID?.trim(), secret = process.env.GOOGLE_ADS_CLIENT_SECRET?.trim();
  if (id || secret) return id && secret && /^[A-Za-z0-9._-]{10,200}$/.test(id) && secret.length >= 8 ? { id, secret } : null;
  return googleClient();
}

/** Whether this server can connect Google Ads accounts, and which settings are missing (names only). */
export function googleAdsSetup() {
  const missing = [!googleAdsClient() && (process.env.GOOGLE_ADS_CLIENT_ID || process.env.GOOGLE_ADS_CLIENT_SECRET ? "GOOGLE_ADS_CLIENT_ID / GOOGLE_ADS_CLIENT_SECRET" : "INBOX_GOOGLE_CLIENT_ID / INBOX_GOOGLE_CLIENT_SECRET"), !vaultConfigured() && "INBOX_TOKEN_ENCRYPTION_KEY"].filter((name): name is string => Boolean(name));
  return { enabled: missing.length === 0, missing, redirectUri: googleAdsRedirectUri(), finalUrlSuffix: GOOGLE_FINAL_URL_SUFFIX };
}

const notAllowed = () => new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can connect ad accounts.");
const cookieOptions = (maxAge: number) => ({ httpOnly: true, secure: secure(), sameSite: "lax" as const, path: COOKIE_PATH, maxAge });

interface ConnectState { v: 1; state: string; verifier: string; uid: string; organizationId: string; expiresAt: number }
/** The grant waiting for the owner's choice: small enough for a cookie (the account list is read again from Google). */
interface PendingGrant { v: 1; uid: string; organizationId: string; refreshToken: string; expiresAt: number }

/** Starts Google's sign-in for Google Ads: sets the sealed state cookie and returns the sign-in address. */
export async function startGoogleAdsConnect(context: Context) {
  if (!isAdministrator(context)) throw notAllowed();
  const client = googleAdsClient();
  if (!client || !googleAdsSetup().enabled) throw new WorkspaceError("GOOGLE_ADS_NOT_CONFIGURED", 409, "Connecting Google Ads is not set up on this server yet. Ask the EstateOS administrator.");
  const state: ConnectState = { v: 1, state: randomBytes(24).toString("base64url"), verifier: randomBytes(48).toString("base64url"), uid: context.request.user.uid,
    organizationId: canonicalUuid(context.organizationId), expiresAt: Date.now() + STATE_TTL_MS };
  (await cookies()).set(stateCookie(), sealSecret(JSON.stringify(state), STATE_BINDING).ciphertext, cookieOptions(STATE_TTL_MS / 1000));
  const url = new URL(endpoints().authorize);
  url.search = new URLSearchParams({
    client_id: client.id, redirect_uri: googleAdsRedirectUri(), response_type: "code", scope: GOOGLE_ADS_SCOPE, access_type: "offline", prompt: "consent",
    include_granted_scopes: "false", state: state.state, code_challenge: pkceChallenge(state.verifier), code_challenge_method: "S256",
  }).toString();
  return { authorizationUrl: url.toString() };
}

function openSealed<T extends { v: 1; expiresAt: number }>(value: string | null | undefined, binding: typeof STATE_BINDING): T | null {
  if (!value) return null;
  try { const parsed = JSON.parse(openSecret(value, "k1", binding)) as T; return parsed?.v === 1 && parsed.expiresAt > Date.now() ? parsed : null; } catch { return null; }
}

class GoogleAdsError extends Error {
  constructor(readonly code: string, readonly reconnect: boolean) { super(code); }
}

async function googleFetch<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) }); }
  catch (error) { throw new GoogleAdsError(error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "TIMEOUT" : "NETWORK", false); }
  const body = await response.json().catch(() => null) as Record<string, unknown> | Array<unknown> | null;
  if (response.ok) return body as T;
  // Google Ads' own reason when it gives one (CUSTOMER_NOT_ENABLED, USER_PERMISSION_DENIED, …), else the general status.
  const code = googleAdsErrorCode(body) ?? String(response.status);
  // A withdrawn or expired grant, or a person who can no longer open the account: the owner must connect again.
  throw new GoogleAdsError(code, code === "invalid_grant" || response.status === 401 || code === "PERMISSION_DENIED" || code === "USER_PERMISSION_DENIED");
}

const form = (values: Record<string, string>) => ({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(values).toString() });

async function accessToken(refreshToken: string) {
  const client = googleAdsClient();
  if (!client) throw new GoogleAdsError("NOT_CONFIGURED", false);
  const body = await googleFetch<{ access_token?: unknown }>(endpoints().token, form({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: client.id, client_secret: client.secret }));
  if (typeof body.access_token !== "string" || !body.access_token) throw new GoogleAdsError("NO_ACCESS_TOKEN", false);
  return body.access_token;
}

/** One read-only query (googleAds:search) on an account, through its manager when it was reached through one. */
const search = (token: string, customerId: string, query: string, loginCustomerId: string | null, pageToken: string | null = null) =>
  googleFetch<unknown>(`${apiBase()}/${apiVersion()}/customers/${customerId}/googleAds:search`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(loginCustomerId ? { "login-customer-id": loginCustomerId } : {}) },
    body: JSON.stringify({ query, ...(pageToken ? { pageToken } : {}) }),
  });

/**
 * The accounts the person can open: their own, and the client accounts of managers they can open (bounded). Accounts
 * Google would not let EstateOS read are returned with Google's reason, so the owner can be told what to fix.
 */
async function accountsFor(token: string): Promise<{ accounts: GoogleAdsAccount[]; listed: number; failures: Array<{ customerId: string; code: string }> }> {
  const ids = parseAccessibleCustomers(await googleFetch<unknown>(`${apiBase()}/${apiVersion()}/customers:listAccessibleCustomers`, { headers: { Authorization: `Bearer ${token}` } }));
  const found = new Map<string, GoogleAdsAccount>();
  const failures: Array<{ customerId: string; code: string }> = [];
  for (const id of ids.slice(0, 20)) {
    let customer: GoogleAdsAccount | null;
    try { customer = parseCustomer(await search(token, id, CUSTOMER_QUERY, null)); }
    catch (error) { failures.push({ customerId: id, code: error instanceof GoogleAdsError ? error.code : "ERROR" }); continue; }
    if (!customer) { failures.push({ customerId: id, code: "UNREADABLE_ANSWER" }); continue; }
    if (!customer.manager) { found.set(customer.customerId, customer); continue; }
    try { for (const client of parseClients(await search(token, id, CLIENTS_QUERY, id), id)) if (!found.has(client.customerId)) found.set(client.customerId, client); }
    catch (error) { failures.push({ customerId: id, code: error instanceof GoogleAdsError ? error.code : "ERROR" }); }
    if (found.size >= MAX_GOOGLE_CHOICES) break;
  }
  // Codes and account IDs only (no token, no account data), so a refusal can be understood from the server's logs.
  if (failures.length) log("accounts_unreadable", { listed: ids.length, failures: failures.slice(0, 10) });
  return { accounts: [...found.values()].slice(0, MAX_GOOGLE_CHOICES), listed: ids.length, failures };
}

export type GoogleAdsConnectOutcome = { ok: true; accounts: number } | { ok: false; code: string; message: string };
const refused = (code: string, message: string): GoogleAdsConnectOutcome => ({ ok: false, code, message });

/** Google's return: exchanges the code, lists the accounts the person can open, and keeps the grant for the choice. */
export async function completeGoogleAdsConnect(url: URL): Promise<GoogleAdsConnectOutcome> {
  const store = await cookies();
  const state = openSealed<ConnectState>(store.get(stateCookie())?.value, STATE_BINDING);
  store.set(stateCookie(), "", cookieOptions(0));
  const returned = url.searchParams.get("state") ?? "";
  if (!state || state.state.length !== returned.length || !timingSafeEqual(Buffer.from(state.state), Buffer.from(returned))) {
    return refused("STATE_INVALID", "This Google sign-in could not be confirmed (it may have expired). Start again from Marketing → Ad accounts.");
  }
  if (url.searchParams.get("error")) return refused("DENIED", "Google sign-in was cancelled, so no account was connected.");
  const code = url.searchParams.get("code") ?? "";
  const client = googleAdsClient();
  if (!/^[A-Za-z0-9._/~-]{10,2048}$/.test(code)) return refused("NO_CODE", "Google did not return a sign-in code. Please try again.");
  if (!client || !googleAdsSetup().enabled) return refused("NOT_CONFIGURED", "Connecting Google Ads is not set up on this server yet.");
  const overview = await asServer("AdPlatformAccountsOverview", dc => sdk.adPlatformAccountsOverview(dc, { organizationId: state.organizationId, actorUid: state.uid, platform: sdk.AdPlatform.GOOGLE }));
  if (!overview.actor) return refused("NOT_ALLOWED", "Your membership no longer allows connecting ad accounts.");

  let refreshToken: string, accounts: GoogleAdsAccount[], listed = 0, failures: Array<{ customerId: string; code: string }> = [];
  try {
    const tokens = await googleFetch<{ access_token?: unknown; refresh_token?: unknown; scope?: unknown }>(endpoints().token,
      form({ grant_type: "authorization_code", code, code_verifier: state.verifier, client_id: client.id, client_secret: client.secret, redirect_uri: googleAdsRedirectUri() }));
    if (typeof tokens.access_token !== "string" || typeof tokens.refresh_token !== "string" || !tokens.refresh_token) return refused("NO_REFRESH_TOKEN", "Google did not give lasting access. Connect again and allow access.");
    if (typeof tokens.scope !== "string" || !tokens.scope.split(/\s+/).includes(GOOGLE_ADS_SCOPE)) return refused("SCOPE_MISSING", "EstateOS needs permission to read your Google Ads data. Connect again and allow it.");
    refreshToken = tokens.refresh_token;
    ({ accounts, listed, failures } = await accountsFor(tokens.access_token));
  } catch (error) {
    const detail = error instanceof GoogleAdsError ? error.code : "ERROR";
    if (detail === "NOT_ADS_USER") return refused("NOT_ADS_USER", explainGoogleAdsRefusal(detail, null));
    return refused(`GOOGLE_${detail}`.slice(0, 60), `Google did not accept the sign-in (${detail}). Please try again.`);
  }
  if (!accounts.length && failures.length) {
    // Google listed accounts but would not let EstateOS read them: say why, in Google's terms made plain.
    const first = failures[0];
    return refused(`GOOGLE_${first.code}`.slice(0, 60), explainGoogleAdsRefusal(first.code, first.customerId));
  }
  if (!accounts.length) return refused("NO_ACCOUNTS", `This Google login has no Google Ads account${listed ? " EstateOS can read" : ""}. Sign in with the Google login you use at ads.google.com.`);
  const pending: PendingGrant = { v: 1, uid: state.uid, organizationId: state.organizationId, refreshToken, expiresAt: Date.now() + STATE_TTL_MS };
  store.set(grantCookie(), sealSecret(JSON.stringify(pending), GRANT_BINDING).ciphertext, cookieOptions(STATE_TTL_MS / 1000));
  console.info(JSON.stringify({ event: "campaigns.google.signed_in", organizationId: state.organizationId, accounts: accounts.length }));
  return { ok: true, accounts: accounts.length };
}

/** The waiting grant of this member and company, with the accounts it can open now (read again from Google). */
async function pendingFor(context: Context) {
  const pending = openSealed<PendingGrant>((await cookies()).get(grantCookie())?.value, GRANT_BINDING);
  if (!pending || pending.uid !== context.request.user.uid || pending.organizationId !== canonicalUuid(context.organizationId)) return null;
  try { return {...pending, accounts: (await accountsFor(await accessToken(pending.refreshToken))).accounts}; }
  catch (error) { throw new WorkspaceError("GOOGLE_ADS_UNAVAILABLE", 503, `Google did not list the accounts (${error instanceof GoogleAdsError ? error.code : "error"}). Connect Google Ads again.`); }
}

/** The accounts from the last sign-in, to choose from (no token), with any already connected. */
export async function pendingGoogleAdsAccounts(context: Context) {
  if (!isAdministrator(context)) throw notAllowed();
  const pending = await pendingFor(context);
  if (!pending) return { accounts: [] as Array<GoogleAdsAccount & { label: string; connectedHere: boolean; connectedElsewhere: boolean }> };
  const existing = (await asServer("AdPlatformAccountsByExternalIds", dc => sdk.adPlatformAccountsByExternalIds(dc, { platform: sdk.AdPlatform.GOOGLE, externalAccountIds: pending.accounts.map(item => item.customerId) }))).accounts;
  const here = canonicalUuid(context.organizationId);
  return {
    accounts: pending.accounts.map(item => {
      const row = existing.find(found => found.externalAccountId === item.customerId);
      return { ...item, label: formatCustomerId(item.customerId), connectedHere: Boolean(row && canonicalUuid(row.organizationId) === here), connectedElsewhere: Boolean(row && canonicalUuid(row.organizationId) !== here) };
    }),
  };
}

/** Connects the accounts the owner chose from the last sign-in, then reads their first 90 days. The grant is then forgotten from the cookie. */
export async function connectGoogleAdsAccounts(context: Context, body: unknown) {
  if (!isAdministrator(context)) throw notAllowed();
  const chosen = body && typeof body === "object" && Array.isArray((body as { customerIds?: unknown }).customerIds) ? (body as { customerIds: unknown[] }).customerIds : [];
  const ids = [...new Set(chosen.filter((item): item is string => typeof item === "string" && /^\d{1,20}$/.test(item)))].slice(0, MAX_GOOGLE_CHOICES);
  if (!ids.length) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose at least one Google Ads account.");
  const pending = await pendingFor(context);
  if (!pending) throw new WorkspaceError("GOOGLE_ADS_SIGN_IN_EXPIRED", 409, "The Google sign-in expired. Connect Google Ads again.");
  const organizationId = canonicalUuid(context.organizationId);
  const existing = (await asServer("AdPlatformAccountsByExternalIds", dc => sdk.adPlatformAccountsByExternalIds(dc, { platform: sdk.AdPlatform.GOOGLE, externalAccountIds: ids }))).accounts;
  const connected: string[] = [], skipped: string[] = [];
  for (const id of ids) {
    const account = pending.accounts.find(item => item.customerId === id);
    if (!account) continue;
    const row = existing.find(item => item.externalAccountId === id);
    if (row && canonicalUuid(row.organizationId) !== organizationId) { skipped.push(account.name); continue; }
    const recordId = row ? canonicalUuid(row.id) : randomUUID();
    const sealed = sealSecret(pending.refreshToken, tokenBinding(organizationId, recordId));
    await asServer("SaveAdPlatformAccount", dc => sdk.saveAdPlatformAccount(dc, {
      organizationId, id: recordId, actorUid: context.request.user.uid, platform: sdk.AdPlatform.GOOGLE, externalAccountId: id, loginAccountId: account.loginCustomerId,
      name: account.name, currency: account.currency, timeZone: account.timeZone, tokenCiphertext: sealed.ciphertext, tokenKeyId: sealed.keyId,
    }));
    connected.push(account.name);
    await syncGoogleAdsAccount(organizationId, recordId).catch(() => null);
  }
  (await cookies()).set(grantCookie(), "", cookieOptions(0));
  console.info(JSON.stringify({ event: "campaigns.google.connect", organizationId, connected: connected.length, skipped: skipped.length }));
  return { connected, skipped };
}

/** The company's connected Google Ads accounts (no tokens). OWNER or ADMIN only. */
export async function listGoogleAdsAccounts(context: Context) {
  if (!isAdministrator(context)) throw notAllowed();
  const data = await asServer("AdPlatformAccountsOverview", dc => sdk.adPlatformAccountsOverview(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, platform: sdk.AdPlatform.GOOGLE }));
  return {
    setup: googleAdsSetup(),
    accounts: data.accounts.map(row => ({
      id: canonicalUuid(row.id), customerId: row.externalAccountId, label: formatCustomerId(row.externalAccountId), viaManager: row.loginAccountId ? formatCustomerId(row.loginAccountId) : null,
      name: row.name, currency: row.currency, timeZone: row.timeZone ?? null, status: row.status, connectedAt: row.connectedAt, lastSyncedAt: row.lastSyncedAt ?? null,
      lastErrorCode: row.lastErrorCode ?? null, firstSyncDone: row.firstSyncDone,
    })),
  };
}
export type GoogleAdsAccountsView = Awaited<ReturnType<typeof listGoogleAdsAccounts>>;

/** Syncs one account now (an owner or administrator pressed Sync now). */
export async function syncGoogleAdsAccountNow(context: Context, id: string) {
  if (!isAdministrator(context)) throw notAllowed();
  const accountId = canonicalUuid(id);
  await asServer("RequestAdPlatformAccountSync", dc => sdk.requestAdPlatformAccountSync(dc, { organizationId: context.organizationId, id: accountId, actorUid: context.request.user.uid }));
  return syncGoogleAdsAccount(canonicalUuid(context.organizationId), accountId);
}

/** Disconnects an account: the grant is withdrawn at Google (best effort) and deleted; spend already read stays. */
export async function disconnectGoogleAdsAccount(context: Context, id: string) {
  if (!isAdministrator(context)) throw notAllowed();
  const organizationId = canonicalUuid(context.organizationId), accountId = canonicalUuid(id);
  const account = (await asServer("AdPlatformAccountSecret", dc => sdk.adPlatformAccountSecret(dc, { organizationId, id: accountId }))).account;
  await asServer("DisconnectAdPlatformAccount", dc => sdk.disconnectAdPlatformAccount(dc, { organizationId, id: accountId, actorUid: context.request.user.uid }));
  // The same grant may serve other accounts of this company (one sign-in, several accounts): it is revoked only when none is left.
  if (account?.tokenCiphertext && account.platform === "GOOGLE") {
    try {
      const token = openSecret(account.tokenCiphertext, account.tokenKeyId ?? "", tokenBinding(organizationId, accountId));
      const others = (await asServer("AdPlatformAccountsOverview", dc => sdk.adPlatformAccountsOverview(dc, { organizationId, actorUid: context.request.user.uid, platform: sdk.AdPlatform.GOOGLE }))).accounts;
      if (!others.length) await fetch(endpoints().revoke, { ...form({ token }), redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => undefined);
    } catch { /* the stored copy is gone either way */ }
  }
  return { disconnected: true };
}

// --- Sync -------------------------------------------------------------------------------------------------------

export interface GoogleSyncResult { status: "SYNCED" | "NEEDS_RECONNECT" | "RETRY" | "MISSING"; campaigns: number; days: number; renamed: number; errorCode?: string }

/** One account: cost per campaign and day is saved, campaigns are created or linked, and ID-tagged leads named. */
export async function syncGoogleAdsAccount(organizationId: string, id: string): Promise<GoogleSyncResult> {
  const account = (await asServer("AdPlatformAccountSecret", dc => sdk.adPlatformAccountSecret(dc, { organizationId, id }))).account;
  if (!account || account.platform !== "GOOGLE") return { status: "MISSING", campaigns: 0, days: 0, renamed: 0 };
  const mark = (status: "CONNECTED" | "NEEDS_RECONNECT", errorCode: string | null, nextSyncAt: Date, synced: boolean, firstSyncDone: boolean) =>
    asServer("MarkAdPlatformAccountSynced", dc => sdk.markAdPlatformAccountSynced(dc, { organizationId, id, status: sdk.AdPlatformAccountStatus[status], errorCode, nextSyncAt: nextSyncAt.toISOString(), synced, firstSyncDone }));

  let refreshToken: string;
  try { refreshToken = openSecret(account.tokenCiphertext ?? "", account.tokenKeyId ?? "", tokenBinding(organizationId, id)); }
  catch { await mark("NEEDS_RECONNECT", "TOKEN_UNREADABLE", new Date(Date.now() + SYNC_EVERY_MS), false, account.firstSyncDone); return { status: "NEEDS_RECONNECT", campaigns: 0, days: 0, renamed: 0, errorCode: "TOKEN_UNREADABLE" }; }

  const window = syncWindow(accountToday(account.timeZone ?? null), account.firstSyncDone);
  const rows: InsightRow[] = [];
  try {
    const token = await accessToken(refreshToken);
    let page: string | null = null;
    for (let index = 0; index < MAX_PAGES; index++) {
      const body: unknown = await search(token, account.externalAccountId, spendQuery(window), account.loginAccountId ?? null, page);
      rows.push(...parseSpend(body));
      page = nextPageToken(body);
      if (!page) break;
    }
  } catch (error) {
    const code = error instanceof GoogleAdsError ? error.code : "ERROR";
    const reconnect = error instanceof GoogleAdsError && error.reconnect;
    log("sync_failed", { organizationId, account: id, code });
    await mark(reconnect ? "NEEDS_RECONNECT" : "CONNECTED", code, new Date(Date.now() + (reconnect ? SYNC_EVERY_MS : 3_600_000)), false, account.firstSyncDone);
    return { status: reconnect ? "NEEDS_RECONNECT" : "RETRY", campaigns: 0, days: 0, renamed: 0, errorCode: code };
  }

  const campaigns = googleCampaigns(rows);
  const campaignIds = await ensureGoogleCampaigns(organizationId, campaigns, account.currency, account.connectedByUid);
  const spend = campaignDays(rows).flatMap(row => {
    const campaignId = campaignIds.get(row.campaignId);
    return campaignId ? [{
      id: stableUuid("google-spend", organizationId, account.externalAccountId, row.campaignId, row.day), campaign_id: campaignId, day: row.day, amount_minor: String(row.spendMinor),
      currency: account.currency, impressions: row.impressions === null ? null : String(row.impressions), clicks: row.clicks === null ? null : String(row.clicks),
    }] : [];
  });
  if (spend.length) await asServer("SaveAdPlatformSpend", dc => sdk.saveAdPlatformSpend(dc, { organizationId, externalAccountId: account.externalAccountId, source: "GOOGLE", rows: spend }));
  const renamed = campaigns.length ? await asServer("RenameGoogleAttributions", dc => sdk.renameGoogleAttributions(dc, { organizationId, campaigns: campaigns.map(item => ({ campaign_id: item.campaignId, key: item.key })) })) : { campaigns: 0 };
  await mark("CONNECTED", null, new Date(Date.now() + SYNC_EVERY_MS), true, true);
  return { status: "SYNCED", campaigns: campaigns.length, days: spend.length, renamed: Number(renamed.campaigns ?? 0) };
}

/**
 * The company's campaign for each Google campaign: the one with its Google ID, else the one with the same key (added by
 * hand or found in leads, which is then linked to Google), else a new one named by Google.
 */
async function ensureGoogleCampaigns(organizationId: string, campaigns: Array<{ campaignId: string; name: string | null; key: string }>, currency: string, createdByUid: string) {
  const ids = new Map<string, string>();
  if (!campaigns.length) return ids;
  const found = await asServer("GoogleCampaignsForSync", dc => sdk.googleCampaignsForSync(dc, { organizationId, googleCampaignIds: campaigns.map(item => item.campaignId), keys: campaigns.map(item => item.key) }));
  for (const item of campaigns) {
    const byId = found.byId.find(row => row.googleCampaignId === item.campaignId);
    if (byId) { ids.set(item.campaignId, canonicalUuid(byId.id)); continue; }
    const byKey = found.byKey.find(row => row.campaignKey === item.key && !row.googleCampaignId);
    if (byKey) {
      await asServer("LinkCampaignToGoogle", dc => sdk.linkCampaignToGoogle(dc, { organizationId, id: byKey.id, googleCampaignId: item.campaignId }));
      ids.set(item.campaignId, canonicalUuid(byKey.id));
      continue;
    }
    const id = stableUuid("google-campaign", organizationId, item.campaignId);
    try {
      await asServer("CreateSyncedGoogleCampaign", dc => sdk.createSyncedGoogleCampaign(dc, { organizationId, id, campaignKey: item.key, name: (item.name ?? item.key).slice(0, 200), googleCampaignId: item.campaignId, currency, createdByUid }));
    } catch {
      // A campaign with this key and another Google ID, or created a moment ago by another sync: its spend is skipped this time.
      const again = await asServer("GoogleCampaignsForSync", dc => sdk.googleCampaignsForSync(dc, { organizationId, googleCampaignIds: [item.campaignId], keys: [] }));
      if (!again.byId[0]) { log("campaign_skipped", { organizationId, campaign: item.campaignId }); continue; }
    }
    ids.set(item.campaignId, id);
  }
  return ids;
}

/** The worker: syncs Google Ads accounts that are due (every 6 hours each, a few per tick). */
export async function syncDueGoogleAdsAccounts(limit = 5) {
  const due = (await asServer("AdPlatformAccountsDue", dc => sdk.adPlatformAccountsDue(dc, { now: new Date().toISOString(), limit, platform: sdk.AdPlatform.GOOGLE }))).accounts;
  const counts = { synced: 0, failed: 0 };
  for (const row of due) {
    const result = await syncGoogleAdsAccount(canonicalUuid(row.organizationId), canonicalUuid(row.id)).catch(() => ({ status: "RETRY" as const }));
    if (result.status === "SYNCED") counts.synced++; else counts.failed++;
  }
  return counts;
}
