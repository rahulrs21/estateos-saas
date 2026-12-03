import { campaignKey, cleanText } from "../lead-capture/attribution";
import type { InsightRow } from "./meta-insights";

/*
 * Phase 7F.4a: Google Ads spend (docs/CAMPAIGNS_PLAN.md#7f4-google-ads-and-tiktok-spend-plan-2026-11-30). Pure: the
 * queries EstateOS sends (GAQL, read-only) and the parsing of Google's answers, which are untrusted: IDs must be
 * digits, names are bounded text, amounts are validated. Google reports cost in micros of the account's currency, per
 * campaign and day in the account's time zone.
 */

export const GOOGLE_ADS_SCOPE = "https://www.googleapis.com/auth/adwords";
/** At most this many accounts are offered from one sign-in (an agency's staff may reach hundreds through a manager). */
export const MAX_GOOGLE_CHOICES = 50;

const digits = (value: unknown) => {
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  return typeof text === "string" && /^\d{1,20}$/.test(text) ? text : null;
};
const whole = (value: unknown) => {
  const text = typeof value === "number" ? String(value) : value;
  return typeof text === "string" && /^\d{1,15}$/.test(text) ? Number(text) : null;
};
const isoDay = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ? value : null;
const currencyOf = (value: unknown) => typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : null;
const timeZoneOf = (value: unknown) => typeof value === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(value) ? value.slice(0, 64) : null;
const results = (raw: unknown) => raw && typeof raw === "object" && Array.isArray((raw as { results?: unknown }).results) ? (raw as { results: unknown[] }).results : [];

/** "1234567890" → "123-456-7890", as Google Ads shows customer IDs. */
export const formatCustomerId = (id: string) => /^\d{10}$/.test(id) ? `${id.slice(0, 3)}-${id.slice(3, 6)}-${id.slice(6)}` : id;

/** The customer IDs the signed-in person can open directly (customers:listAccessibleCustomers). */
export function parseAccessibleCustomers(raw: unknown): string[] {
  const names = raw && typeof raw === "object" && Array.isArray((raw as { resourceNames?: unknown }).resourceNames) ? (raw as { resourceNames: unknown[] }).resourceNames : [];
  const ids = names.flatMap(name => typeof name === "string" && /^customers\/\d{1,20}$/.test(name) ? [name.slice(10)] : []);
  return [...new Set(ids)].slice(0, 100);
}

export interface GoogleAdsAccount { customerId: string; name: string; currency: string; timeZone: string | null; manager: boolean; test: boolean; loginCustomerId: string | null }

export const CUSTOMER_QUERY = "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.manager, customer.test_account FROM customer LIMIT 1";
/** A manager's own client accounts, one level down, that are not managers themselves. */
export const CLIENTS_QUERY = "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.time_zone, customer_client.manager, customer_client.test_account, customer_client.level, customer_client.status FROM customer_client WHERE customer_client.level = 1 AND customer_client.manager = FALSE AND customer_client.status = 'ENABLED'";

function account(row: Record<string, unknown> | undefined, loginCustomerId: string | null): GoogleAdsAccount | null {
  const customerId = digits(row?.id), currency = currencyOf(row?.currencyCode);
  if (!row || !customerId || !currency) return null;
  const name = cleanText(row.descriptiveName, 200) ?? `Google Ads ${formatCustomerId(customerId)}`;
  return { customerId, name, currency, timeZone: timeZoneOf(row.timeZone), manager: row.manager === true, test: row.testAccount === true, loginCustomerId };
}

/** The account a customer query describes (null when Google's answer does not validate). */
export const parseCustomer = (raw: unknown) => account((results(raw)[0] as { customer?: Record<string, unknown> } | undefined)?.customer, null);

/** A manager's client accounts, reached through that manager (its ID becomes the login-customer-id). */
export function parseClients(raw: unknown, managerId: string): GoogleAdsAccount[] {
  return results(raw).flatMap(item => {
    const row = (item as { customerClient?: Record<string, unknown> } | null)?.customerClient;
    const found = account(row, managerId);
    return found && !found.manager && found.customerId !== managerId ? [found] : [];
  });
}

/** The campaigns' daily cost for a date range (both ends included, the account's days). Dates are validated here. */
export function spendQuery(window: { since: string; until: string }) {
  if (!isoDay(window.since) || !isoDay(window.until) || window.since > window.until) throw new Error("Invalid date range.");
  return `SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks FROM campaign WHERE segments.date BETWEEN '${window.since}' AND '${window.until}'`;
}

/** Micros of the account's currency (as a decimal string) → minor units (cents), rounded; null when not a plain amount. */
export function microsToMinor(value: unknown): number | null {
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value ?? "0";
  if (typeof text !== "string" || !/^\d{1,18}$/.test(text)) return null;
  const minor = Math.round(Number(text) / 10_000);
  return Number.isSafeInteger(minor) ? minor : null;
}

/** One page of the spend query to rows in the same shape as Meta's (one per campaign and day; no ad level). */
export function parseSpend(raw: unknown): InsightRow[] {
  return results(raw).slice(0, 10_000).flatMap((item): InsightRow[] => {
    const row = (item ?? {}) as { campaign?: Record<string, unknown>; metrics?: Record<string, unknown>; segments?: Record<string, unknown> };
    const campaignId = digits(row.campaign?.id), day = isoDay(row.segments?.date), spendMinor = microsToMinor(row.metrics?.costMicros);
    if (!campaignId || !day || spendMinor === null) return [];
    return [{ campaignId, campaignName: cleanText(row.campaign?.name, 300), adsetId: null, adId: null, day, spendMinor, impressions: whole(row.metrics?.impressions), clicks: whole(row.metrics?.clicks) }];
  });
}

export const nextPageToken = (raw: unknown) => {
  const token = raw && typeof raw === "object" ? (raw as { nextPageToken?: unknown }).nextPageToken : undefined;
  return typeof token === "string" && /^[A-Za-z0-9_=+/-]{1,1024}$/.test(token) ? token : null;
};

/** The key a Google campaign's leads are grouped by: its name, the same rule as lead capture; its ID when it has no name. */
export const googleCampaignKey = (name: string | null, id: string) => campaignKey(name) ?? `google campaign ${id}`;

/** Each Google campaign once, by its newest name, with its key. */
export function googleCampaigns(rows: InsightRow[]) {
  const campaigns = new Map<string, { campaignId: string; name: string | null; day: string }>();
  for (const row of rows) {
    const current = campaigns.get(row.campaignId);
    if (!current || (row.campaignName && row.day >= current.day)) campaigns.set(row.campaignId, { campaignId: row.campaignId, name: row.campaignName ?? current?.name ?? null, day: row.day });
  }
  return [...campaigns.values()].map(item => ({ campaignId: item.campaignId, name: item.name, key: googleCampaignKey(item.name, item.campaignId) }));
}

/**
 * Google Ads' own reason in an error answer ("CUSTOMER_NOT_ENABLED", "USER_PERMISSION_DENIED", …), from
 * error.details[].errors[].errorCode, else the general status ("PERMISSION_DENIED"); null when the body has neither.
 */
export function googleAdsErrorCode(body: unknown): string | null {
  const error = body && typeof body === "object" && !Array.isArray(body) ? (body as { error?: unknown }).error : null;
  if (typeof error === "string") return error.replace(/[^A-Za-z0-9_]/g, "_").slice(0, 60) || null;
  if (!error || typeof error !== "object") return null;
  const details = Array.isArray((error as { details?: unknown }).details) ? (error as { details: unknown[] }).details : [];
  for (const detail of details) {
    const errors = detail && typeof detail === "object" && Array.isArray((detail as { errors?: unknown }).errors) ? (detail as { errors: unknown[] }).errors : [];
    for (const item of errors) {
      const errorCode = item && typeof item === "object" ? (item as { errorCode?: unknown }).errorCode : null;
      if (errorCode && typeof errorCode === "object") {
        const value = Object.values(errorCode as Record<string, unknown>).find(entry => typeof entry === "string" && /^[A-Z0-9_]{2,60}$/.test(entry));
        if (typeof value === "string") return value;
      }
    }
  }
  const status = (error as { status?: unknown }).status;
  return typeof status === "string" && /^[A-Z0-9_]{2,60}$/.test(status) ? status : null;
}

/** Why Google Ads would not let EstateOS read an account, in words an owner can act on. */
export function explainGoogleAdsRefusal(code: string, customerId: string | null) {
  const account = customerId ? `the Google Ads account ${formatCustomerId(customerId)}` : "your Google Ads account";
  switch (code) {
    case "NOT_ADS_USER":
      return "This Google login has no Google Ads account. Sign in with the Google login you use at ads.google.com.";
    case "CUSTOMER_NOT_ENABLED":
      return `Google says ${account} is not active yet, or was cancelled. Finish its setup in Google Ads (including billing) so it shows as active, then connect again.`;
    case "USER_PERMISSION_DENIED":
      return `This Google login cannot read ${account} through Google's API. Make sure it is a user of that account in Google Ads (Admin → Access and security), then connect again.`;
    case "DEVELOPER_TOKEN_NOT_APPROVED": case "DEVELOPER_TOKEN_PROHIBITED": case "PROJECT_DISABLED": case "PROJECT_NOT_FOUND":
      return `Google has not yet allowed EstateOS's Google Cloud project to read real Google Ads accounts (${code}). Check the Google Ads API access level in Google Cloud.`;
    default:
      return `Google Ads would not let EstateOS read ${account} (${code}). Try again in a few minutes; if it keeps happening, send this code to EstateOS support.`;
  }
}

/** What to paste in the Google Ads account's Final URL suffix, so each lead carries its campaign's ID. */
export const GOOGLE_FINAL_URL_SUFFIX = "utm_source=google&utm_medium=cpc&utm_campaign={campaignid}";
