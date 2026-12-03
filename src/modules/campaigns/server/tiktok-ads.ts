import "server-only";

import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import * as sdk from "@dataconnect/admin-generated";
import { stableUuid } from "@/modules/automations/ids";
import { getAppOrigin } from "@/modules/auth/server/config";
import { asServer, isAdministrator, type Context } from "@/modules/communications/server/data";
import { openSecret, sealSecret, vaultConfigured, type VaultBinding } from "@/modules/inbox/vault";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import {
  MAX_TIKTOK_CHOICES, TIKTOK_URL_PARAMETERS, hasMorePages, parseAdvertisers, parseReport, parseTokenExchange, reportQuery, reportWindows, tiktokCampaigns, tiktokFailure, tiktokNeedsReconnect,
  type TikTokAdvertiser,
} from "../tiktok-ads";
import { accountToday, campaignDays, syncWindow, SYNC_EVERY_MS, type InsightRow } from "../meta-insights";

/*
 * Phase 7F.4b: TikTok ad accounts (docs/CAMPAIGNS_PLAN.md#7f4-google-ads-and-tiktok-spend-plan-2026-11-30). An OWNER or
 * ADMIN authorizes EstateOS's TikTok app on TikTok for Business (the app asks only for ad account and reporting
 * permissions) and chooses which of the authorized advertisers to connect; EstateOS reads each advertiser's daily spend
 * per campaign and never changes anything in TikTok. The return is trusted only through a sealed, single-use, 10-minute
 * state cookie bound to the member and company. The access token waits for the choice in a second sealed cookie (never
 * in the page), and is then encrypted for each account row (purpose "tiktok-ads-token"). TikTok expects the token in an
 * Access-Token header; it is never logged or put in a URL.
 */

const COOKIE_PATH = "/api/campaigns/tiktok";
const STATE_TTL_MS = 10 * 60_000;
const secure = () => process.env.NODE_ENV === "production";
const stateCookie = () => secure() ? "__Secure-estateos_tiktok_ads_oauth" : "estateos_tiktok_ads_oauth";
const grantCookie = () => secure() ? "__Secure-estateos_tiktok_ads_grant" : "estateos_tiktok_ads_grant";
const STATE_BINDING = { purpose: "tiktok-ads-oauth-state", organizationId: "-", recordId: "-" };
const GRANT_BINDING = { purpose: "tiktok-ads-pending-grant", organizationId: "-", recordId: "-" };
const tokenBinding = (organizationId: string, id: string): VaultBinding => ({ purpose: "tiktok-ads-token", organizationId: canonicalUuid(organizationId), recordId: canonicalUuid(id) });
const MAX_PAGES = 20;
const TIMEOUT_MS = 20_000;
const log = (event: string, detail: Record<string, unknown>) => console.warn(JSON.stringify({ event: `campaigns.tiktok.${event}`, ...detail }));

export const tiktokAdsRedirectUri = () => `${getAppOrigin()}${COOKIE_PATH}/callback`;
const localOverride = (name: string) => {
  const value = process.env[name]?.trim();
  return value && process.env.NODE_ENV !== "production" && /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(value) ? value : null;
};
/** TikTok API for Business. Tests may point these at a local fake server; nothing else is accepted. */
const apiBase = () => localOverride("TIKTOK_API_BASE") ?? "https://business-api.tiktok.com";
const authBase = () => localOverride("TIKTOK_AUTH_BASE") ?? "https://business-api.tiktok.com";

/** The TikTok app from the server environment (never from the browser). */
function tiktokApp() {
  const id = process.env.TIKTOK_APP_ID?.trim(), secret = process.env.TIKTOK_APP_SECRET?.trim();
  return id && secret && /^\d{5,30}$/.test(id) && secret.length >= 8 ? { id, secret } : null;
}

/** Whether this server can connect TikTok ad accounts, and which settings are missing (names only). */
export function tiktokAdsSetup() {
  const missing = [!tiktokApp() && "TIKTOK_APP_ID / TIKTOK_APP_SECRET", !vaultConfigured() && "INBOX_TOKEN_ENCRYPTION_KEY"].filter((name): name is string => Boolean(name));
  return { enabled: missing.length === 0, missing, redirectUri: tiktokAdsRedirectUri(), urlParameters: TIKTOK_URL_PARAMETERS };
}

const notAllowed = () => new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can connect ad accounts.");
const cookieOptions = (maxAge: number) => ({ httpOnly: true, secure: secure(), sameSite: "lax" as const, path: COOKIE_PATH, maxAge });

interface ConnectState { v: 1; state: string; uid: string; organizationId: string; expiresAt: number }
/** The authorization waiting for the owner's choice: small enough for a cookie (the advertisers are read again). */
interface PendingGrant { v: 1; uid: string; organizationId: string; accessToken: string; advertiserIds: string[]; expiresAt: number }

/** Starts TikTok's advertiser authorization: sets the sealed state cookie and returns TikTok's address. */
export async function startTikTokAdsConnect(context: Context) {
  if (!isAdministrator(context)) throw notAllowed();
  const app = tiktokApp();
  if (!app || !tiktokAdsSetup().enabled) throw new WorkspaceError("TIKTOK_ADS_NOT_CONFIGURED", 409, "Connecting TikTok ad accounts is not set up on this server yet. Ask the EstateOS administrator.");
  const state: ConnectState = { v: 1, state: randomBytes(24).toString("base64url"), uid: context.request.user.uid, organizationId: canonicalUuid(context.organizationId), expiresAt: Date.now() + STATE_TTL_MS };
  (await cookies()).set(stateCookie(), sealSecret(JSON.stringify(state), STATE_BINDING).ciphertext, cookieOptions(STATE_TTL_MS / 1000));
  const url = new URL(`${authBase()}/portal/auth`);
  url.search = new URLSearchParams({ app_id: app.id, state: state.state, redirect_uri: tiktokAdsRedirectUri() }).toString();
  return { authorizationUrl: url.toString() };
}

function openSealed<T extends { v: 1; expiresAt: number }>(value: string | null | undefined, binding: typeof STATE_BINDING): T | null {
  if (!value) return null;
  try { const parsed = JSON.parse(openSecret(value, "k1", binding)) as T; return parsed?.v === 1 && parsed.expiresAt > Date.now() ? parsed : null; } catch { return null; }
}

class TikTokError extends Error {
  constructor(readonly code: string, readonly reconnect: boolean, message = code) { super(message); }
}

/** One call to TikTok: its envelope is checked here (code 0 is success), so callers get data or a TikTokError. */
async function tiktok(path: string, init: { method: "GET" | "POST"; token?: string; query?: URLSearchParams; body?: unknown }) {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}/open_api/v1.3/${path}${init.query ? `?${init.query}` : ""}`, {
      method: init.method, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { ...(init.token ? { "Access-Token": init.token } : {}), ...(init.body ? { "Content-Type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch (error) { throw new TikTokError(error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "TIMEOUT" : "NETWORK", false); }
  const body = await response.json().catch(() => null);
  const failure = tiktokFailure(body) ?? (response.ok ? null : { code: String(response.status), message: `HTTP ${response.status}` });
  if (failure) throw new TikTokError(failure.code, tiktokNeedsReconnect(failure.code) || response.status === 401, failure.message);
  return body;
}

/** The authorized advertisers' names, currencies and time zones (in batches; bounded). */
async function advertisersFor(token: string, ids: string[]): Promise<TikTokAdvertiser[]> {
  const found: TikTokAdvertiser[] = [];
  for (let index = 0; index < Math.min(ids.length, MAX_TIKTOK_CHOICES); index += 50) {
    const batch = ids.slice(index, Math.min(index + 50, MAX_TIKTOK_CHOICES));
    found.push(...parseAdvertisers(await tiktok("advertiser/info/", { method: "GET", token,
      query: new URLSearchParams({ advertiser_ids: JSON.stringify(batch), fields: JSON.stringify(["advertiser_id", "name", "currency", "timezone", "display_timezone"]) }) })));
  }
  return found;
}

export type TikTokAdsConnectOutcome = { ok: true; accounts: number } | { ok: false; code: string; message: string };
const refused = (code: string, message: string): TikTokAdsConnectOutcome => ({ ok: false, code, message });

/** TikTok's return: exchanges the authorization code and keeps the token for the owner's choice. */
export async function completeTikTokAdsConnect(url: URL): Promise<TikTokAdsConnectOutcome> {
  const store = await cookies();
  const state = openSealed<ConnectState>(store.get(stateCookie())?.value, STATE_BINDING);
  store.set(stateCookie(), "", cookieOptions(0));
  const returned = url.searchParams.get("state") ?? "";
  if (!state || state.state.length !== returned.length || !timingSafeEqual(Buffer.from(state.state), Buffer.from(returned))) {
    return refused("STATE_INVALID", "This TikTok authorization could not be confirmed (it may have expired). Start again from Marketing → Ad accounts.");
  }
  const code = url.searchParams.get("auth_code") ?? url.searchParams.get("code") ?? "";
  if (!code) return refused("DENIED", "TikTok authorization was cancelled, so no ad account was connected.");
  if (!/^[A-Za-z0-9._-]{10,512}$/.test(code)) return refused("NO_CODE", "TikTok did not return an authorization code. Please try again.");
  const app = tiktokApp();
  if (!app || !tiktokAdsSetup().enabled) return refused("NOT_CONFIGURED", "Connecting TikTok ad accounts is not set up on this server yet.");
  const overview = await asServer("AdPlatformAccountsOverview", dc => sdk.adPlatformAccountsOverview(dc, { organizationId: state.organizationId, actorUid: state.uid, platform: sdk.AdPlatform.TIKTOK }));
  if (!overview.actor) return refused("NOT_ALLOWED", "Your membership no longer allows connecting ad accounts.");

  let grant: { accessToken: string; advertiserIds: string[] } | null;
  try { grant = parseTokenExchange(await tiktok("oauth2/access_token/", { method: "POST", body: { app_id: app.id, secret: app.secret, auth_code: code } })); }
  catch (error) {
    const detail = error instanceof TikTokError ? error.code : "ERROR";
    return refused(`TIKTOK_${detail}`.slice(0, 60), `TikTok did not accept the authorization (${detail}${error instanceof TikTokError && error.message !== error.code ? `: ${error.message}` : ""}). Please try again.`);
  }
  if (!grant) return refused("NO_TOKEN", "TikTok did not return access. Please authorize again.");
  if (!grant.advertiserIds.length) return refused("NO_ACCOUNTS", "No TikTok ad account was authorized. Authorize again and tick your company's ad accounts in TikTok's window.");
  const pending: PendingGrant = { v: 1, uid: state.uid, organizationId: state.organizationId, accessToken: grant.accessToken, advertiserIds: grant.advertiserIds.slice(0, MAX_TIKTOK_CHOICES), expiresAt: Date.now() + STATE_TTL_MS };
  store.set(grantCookie(), sealSecret(JSON.stringify(pending), GRANT_BINDING).ciphertext, cookieOptions(STATE_TTL_MS / 1000));
  console.info(JSON.stringify({ event: "campaigns.tiktok.authorized", organizationId: state.organizationId, accounts: pending.advertiserIds.length }));
  return { ok: true, accounts: pending.advertiserIds.length };
}

/** The waiting authorization of this member and company, with its advertisers read from TikTok. */
async function pendingFor(context: Context) {
  const pending = openSealed<PendingGrant>((await cookies()).get(grantCookie())?.value, GRANT_BINDING);
  if (!pending || pending.uid !== context.request.user.uid || pending.organizationId !== canonicalUuid(context.organizationId)) return null;
  try { return { ...pending, accounts: await advertisersFor(pending.accessToken, pending.advertiserIds) }; }
  catch (error) { throw new WorkspaceError("TIKTOK_ADS_UNAVAILABLE", 503, `TikTok did not list the ad accounts (${error instanceof TikTokError ? error.code : "error"}). Connect TikTok again.`); }
}

/** The advertisers from the last authorization, to choose from (no token), with any already connected. */
export async function pendingTikTokAdsAccounts(context: Context) {
  if (!isAdministrator(context)) throw notAllowed();
  const pending = await pendingFor(context);
  if (!pending) return { accounts: [] as Array<TikTokAdvertiser & { connectedHere: boolean; connectedElsewhere: boolean }> };
  const existing = (await asServer("AdPlatformAccountsByExternalIds", dc => sdk.adPlatformAccountsByExternalIds(dc, { platform: sdk.AdPlatform.TIKTOK, externalAccountIds: pending.accounts.map(item => item.advertiserId) }))).accounts;
  const here = canonicalUuid(context.organizationId);
  return {
    accounts: pending.accounts.map(item => {
      const row = existing.find(found => found.externalAccountId === item.advertiserId);
      return { ...item, connectedHere: Boolean(row && canonicalUuid(row.organizationId) === here), connectedElsewhere: Boolean(row && canonicalUuid(row.organizationId) !== here) };
    }),
  };
}

/** Connects the advertisers the owner chose, then reads their first 90 days. The token is then forgotten from the cookie. */
export async function connectTikTokAdsAccounts(context: Context, body: unknown) {
  if (!isAdministrator(context)) throw notAllowed();
  const chosen = body && typeof body === "object" && Array.isArray((body as { advertiserIds?: unknown }).advertiserIds) ? (body as { advertiserIds: unknown[] }).advertiserIds : [];
  const ids = [...new Set(chosen.filter((item): item is string => typeof item === "string" && /^\d{1,25}$/.test(item)))].slice(0, MAX_TIKTOK_CHOICES);
  if (!ids.length) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose at least one TikTok ad account.");
  const pending = await pendingFor(context);
  if (!pending) throw new WorkspaceError("TIKTOK_ADS_SIGN_IN_EXPIRED", 409, "The TikTok authorization expired. Connect TikTok again.");
  const organizationId = canonicalUuid(context.organizationId);
  const existing = (await asServer("AdPlatformAccountsByExternalIds", dc => sdk.adPlatformAccountsByExternalIds(dc, { platform: sdk.AdPlatform.TIKTOK, externalAccountIds: ids }))).accounts;
  const connected: string[] = [], skipped: string[] = [];
  for (const id of ids) {
    const account = pending.accounts.find(item => item.advertiserId === id);
    if (!account) continue;
    const row = existing.find(item => item.externalAccountId === id);
    if (row && canonicalUuid(row.organizationId) !== organizationId) { skipped.push(account.name); continue; }
    const recordId = row ? canonicalUuid(row.id) : randomUUID();
    const sealed = sealSecret(pending.accessToken, tokenBinding(organizationId, recordId));
    await asServer("SaveAdPlatformAccount", dc => sdk.saveAdPlatformAccount(dc, {
      organizationId, id: recordId, actorUid: context.request.user.uid, platform: sdk.AdPlatform.TIKTOK, externalAccountId: id, loginAccountId: null,
      name: account.name, currency: account.currency, timeZone: account.timeZone, tokenCiphertext: sealed.ciphertext, tokenKeyId: sealed.keyId,
    }));
    connected.push(account.name);
    await syncTikTokAdsAccount(organizationId, recordId).catch(() => null);
  }
  (await cookies()).set(grantCookie(), "", cookieOptions(0));
  console.info(JSON.stringify({ event: "campaigns.tiktok.connect", organizationId, connected: connected.length, skipped: skipped.length }));
  return { connected, skipped };
}

/** The company's connected TikTok ad accounts (no tokens). OWNER or ADMIN only. */
export async function listTikTokAdsAccounts(context: Context) {
  if (!isAdministrator(context)) throw notAllowed();
  const data = await asServer("AdPlatformAccountsOverview", dc => sdk.adPlatformAccountsOverview(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, platform: sdk.AdPlatform.TIKTOK }));
  return {
    setup: tiktokAdsSetup(),
    accounts: data.accounts.map(row => ({
      id: canonicalUuid(row.id), advertiserId: row.externalAccountId, name: row.name, currency: row.currency, timeZone: row.timeZone ?? null, status: row.status,
      connectedAt: row.connectedAt, lastSyncedAt: row.lastSyncedAt ?? null, lastErrorCode: row.lastErrorCode ?? null, firstSyncDone: row.firstSyncDone,
    })),
  };
}
export type TikTokAdsAccountsView = Awaited<ReturnType<typeof listTikTokAdsAccounts>>;

/** Syncs one account now (an owner or administrator pressed Sync now). */
export async function syncTikTokAdsAccountNow(context: Context, id: string) {
  if (!isAdministrator(context)) throw notAllowed();
  const accountId = canonicalUuid(id);
  await asServer("RequestAdPlatformAccountSync", dc => sdk.requestAdPlatformAccountSync(dc, { organizationId: context.organizationId, id: accountId, actorUid: context.request.user.uid }));
  return syncTikTokAdsAccount(canonicalUuid(context.organizationId), accountId);
}

/** Disconnects an account: its token is deleted (and withdrawn at TikTok when no other account of the company uses TikTok); spend already read stays. */
export async function disconnectTikTokAdsAccount(context: Context, id: string) {
  if (!isAdministrator(context)) throw notAllowed();
  const organizationId = canonicalUuid(context.organizationId), accountId = canonicalUuid(id);
  const account = (await asServer("AdPlatformAccountSecret", dc => sdk.adPlatformAccountSecret(dc, { organizationId, id: accountId }))).account;
  await asServer("DisconnectAdPlatformAccount", dc => sdk.disconnectAdPlatformAccount(dc, { organizationId, id: accountId, actorUid: context.request.user.uid }));
  const app = tiktokApp();
  if (app && account?.tokenCiphertext && account.platform === "TIKTOK") {
    try {
      const token = openSecret(account.tokenCiphertext, account.tokenKeyId ?? "", tokenBinding(organizationId, accountId));
      const others = (await asServer("AdPlatformAccountsOverview", dc => sdk.adPlatformAccountsOverview(dc, { organizationId, actorUid: context.request.user.uid, platform: sdk.AdPlatform.TIKTOK }))).accounts;
      if (!others.length) await tiktok("oauth2/revoke_token/", { method: "POST", body: { app_id: app.id, secret: app.secret, access_token: token } }).catch(() => undefined);
    } catch { /* the stored copy is gone either way */ }
  }
  return { disconnected: true };
}

// --- Sync -------------------------------------------------------------------------------------------------------

export interface TikTokSyncResult { status: "SYNCED" | "NEEDS_RECONNECT" | "RETRY" | "MISSING"; campaigns: number; days: number; errorCode?: string }

/** One account: spend per campaign and day is saved, and campaigns are created or linked. */
export async function syncTikTokAdsAccount(organizationId: string, id: string): Promise<TikTokSyncResult> {
  const account = (await asServer("AdPlatformAccountSecret", dc => sdk.adPlatformAccountSecret(dc, { organizationId, id }))).account;
  if (!account || account.platform !== "TIKTOK") return { status: "MISSING", campaigns: 0, days: 0 };
  const mark = (status: "CONNECTED" | "NEEDS_RECONNECT", errorCode: string | null, nextSyncAt: Date, synced: boolean, firstSyncDone: boolean) =>
    asServer("MarkAdPlatformAccountSynced", dc => sdk.markAdPlatformAccountSynced(dc, { organizationId, id, status: sdk.AdPlatformAccountStatus[status], errorCode, nextSyncAt: nextSyncAt.toISOString(), synced, firstSyncDone }));

  let token: string;
  try { token = openSecret(account.tokenCiphertext ?? "", account.tokenKeyId ?? "", tokenBinding(organizationId, id)); }
  catch { await mark("NEEDS_RECONNECT", "TOKEN_UNREADABLE", new Date(Date.now() + SYNC_EVERY_MS), false, account.firstSyncDone); return { status: "NEEDS_RECONNECT", campaigns: 0, days: 0, errorCode: "TOKEN_UNREADABLE" }; }

  const rows: InsightRow[] = [];
  try {
    for (const window of reportWindows(syncWindow(accountToday(account.timeZone ?? null), account.firstSyncDone))) {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const body = await tiktok("report/integrated/get/", { method: "GET", token, query: reportQuery(account.externalAccountId, window, page) });
        rows.push(...parseReport(body));
        if (!hasMorePages(body)) break;
      }
    }
  } catch (error) {
    const code = error instanceof TikTokError ? error.code : "ERROR";
    const reconnect = error instanceof TikTokError && error.reconnect;
    log("sync_failed", { organizationId, account: id, code });
    await mark(reconnect ? "NEEDS_RECONNECT" : "CONNECTED", code, new Date(Date.now() + (reconnect ? SYNC_EVERY_MS : 3_600_000)), false, account.firstSyncDone);
    return { status: reconnect ? "NEEDS_RECONNECT" : "RETRY", campaigns: 0, days: 0, errorCode: code };
  }

  const campaigns = tiktokCampaigns(rows);
  const campaignIds = await ensureTikTokCampaigns(organizationId, campaigns, account.currency, account.connectedByUid);
  const spend = campaignDays(rows).flatMap(row => {
    const campaignId = campaignIds.get(row.campaignId);
    return campaignId ? [{
      id: stableUuid("tiktok-spend", organizationId, account.externalAccountId, row.campaignId, row.day), campaign_id: campaignId, day: row.day, amount_minor: String(row.spendMinor),
      currency: account.currency, impressions: row.impressions === null ? null : String(row.impressions), clicks: row.clicks === null ? null : String(row.clicks),
    }] : [];
  });
  if (spend.length) await asServer("SaveAdPlatformSpend", dc => sdk.saveAdPlatformSpend(dc, { organizationId, externalAccountId: account.externalAccountId, source: "TIKTOK", rows: spend }));
  await mark("CONNECTED", null, new Date(Date.now() + SYNC_EVERY_MS), true, true);
  return { status: "SYNCED", campaigns: campaigns.length, days: spend.length };
}

/** The company's campaign for each TikTok campaign: by TikTok ID, else by key (then linked), else a new one named by TikTok. */
async function ensureTikTokCampaigns(organizationId: string, campaigns: Array<{ campaignId: string; name: string | null; key: string }>, currency: string, createdByUid: string) {
  const ids = new Map<string, string>();
  if (!campaigns.length) return ids;
  const found = await asServer("TikTokCampaignsForSync", dc => sdk.tikTokCampaignsForSync(dc, { organizationId, tiktokCampaignIds: campaigns.map(item => item.campaignId), keys: campaigns.map(item => item.key) }));
  for (const item of campaigns) {
    const byId = found.byId.find(row => row.tiktokCampaignId === item.campaignId);
    if (byId) { ids.set(item.campaignId, canonicalUuid(byId.id)); continue; }
    const byKey = found.byKey.find(row => row.campaignKey === item.key && !row.tiktokCampaignId);
    if (byKey) {
      await asServer("LinkCampaignToTikTok", dc => sdk.linkCampaignToTikTok(dc, { organizationId, id: byKey.id, tiktokCampaignId: item.campaignId }));
      ids.set(item.campaignId, canonicalUuid(byKey.id));
      continue;
    }
    const id = stableUuid("tiktok-campaign", organizationId, item.campaignId);
    try {
      await asServer("CreateSyncedTikTokCampaign", dc => sdk.createSyncedTikTokCampaign(dc, { organizationId, id, campaignKey: item.key, name: (item.name ?? item.key).slice(0, 200), tiktokCampaignId: item.campaignId, currency, createdByUid }));
    } catch {
      const again = await asServer("TikTokCampaignsForSync", dc => sdk.tikTokCampaignsForSync(dc, { organizationId, tiktokCampaignIds: [item.campaignId], keys: [] }));
      if (!again.byId[0]) { log("campaign_skipped", { organizationId, campaign: item.campaignId }); continue; }
    }
    ids.set(item.campaignId, id);
  }
  return ids;
}

/** The worker: syncs TikTok ad accounts that are due (every 6 hours each, a few per tick). */
export async function syncDueTikTokAdsAccounts(limit = 5) {
  const due = (await asServer("AdPlatformAccountsDue", dc => sdk.adPlatformAccountsDue(dc, { now: new Date().toISOString(), limit, platform: sdk.AdPlatform.TIKTOK }))).accounts;
  const counts = { synced: 0, failed: 0 };
  for (const row of due) {
    const result = await syncTikTokAdsAccount(canonicalUuid(row.organizationId), canonicalUuid(row.id)).catch(() => ({ status: "RETRY" as const }));
    if (result.status === "SYNCED") counts.synced++; else counts.failed++;
  }
  return counts;
}
