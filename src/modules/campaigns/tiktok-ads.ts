import { campaignKey, cleanText } from "../lead-capture/attribution";
import type { InsightRow } from "./meta-insights";

/*
 * Phase 7F.4b: TikTok ad spend (docs/CAMPAIGNS_PLAN.md#7f4-google-ads-and-tiktok-spend-plan-2026-11-30). Pure: the
 * report requests EstateOS sends (TikTok API for Business v1.3, read-only) and the parsing of TikTok's answers, which
 * are untrusted: IDs must be digits, names are bounded text, amounts are validated. TikTok reports spend in the
 * advertiser's currency, per campaign and day in the advertiser's time zone. Its answers carry {code, message, data};
 * code 0 is success.
 */

/** TikTok allows at most this many days in one daily report: a 90-day first read is split into windows. */
export const TIKTOK_MAX_DAYS = 30;
export const TIKTOK_PAGE_SIZE = 1000;
/** At most this many advertisers are offered from one authorization. */
export const MAX_TIKTOK_CHOICES = 50;

const digits = (value: unknown) => {
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  return typeof text === "string" && /^\d{1,25}$/.test(text) ? text : null;
};
const whole = (value: unknown) => {
  const text = typeof value === "number" && Number.isFinite(value) ? String(Math.trunc(value)) : value;
  return typeof text === "string" && /^\d{1,15}$/.test(text) ? Number(text) : null;
};
const currencyOf = (value: unknown) => typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : null;
const timeZoneOf = (value: unknown) => typeof value === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(value) ? value.slice(0, 64) : null;
const dataOf = (raw: unknown) => raw && typeof raw === "object" ? (raw as { data?: unknown }).data : undefined;
const listOf = (raw: unknown) => {
  const data = dataOf(raw);
  return data && typeof data === "object" && Array.isArray((data as { list?: unknown }).list) ? (data as { list: unknown[] }).list : [];
};

/** TikTok's error in an answer: its code (not 0) and a short message, or null when the answer is a success. */
export function tiktokFailure(raw: unknown): { code: string; message: string } | null {
  if (!raw || typeof raw !== "object") return { code: "NO_ANSWER", message: "TikTok sent no answer." };
  const code = (raw as { code?: unknown }).code;
  if (code === 0 || code === "0") return null;
  const message = (raw as { message?: unknown }).message;
  return { code: typeof code === "number" || (typeof code === "string" && /^\d{1,8}$/.test(code)) ? String(code) : "UNKNOWN",
    message: typeof message === "string" ? message.replace(/\s+/g, " ").replace(/token[^.]*/gi, "token problem").slice(0, 200) : "TikTok refused the request." };
}

/** TikTok codes meaning the authorization is gone (revoked, expired or invalid): the owner must connect again. */
export const tiktokNeedsReconnect = (code: string) => /^401\d\d$/.test(code) || code === "40001" || code === "40002";

/** The access token and the advertisers the person authorized, from the token exchange. */
export function parseTokenExchange(raw: unknown): { accessToken: string; advertiserIds: string[] } | null {
  const data = dataOf(raw) as { access_token?: unknown; advertiser_ids?: unknown } | undefined;
  const token = typeof data?.access_token === "string" && /^[A-Za-z0-9._-]{20,512}$/.test(data.access_token) ? data.access_token : null;
  if (!token) return null;
  const ids = Array.isArray(data?.advertiser_ids) ? data.advertiser_ids.map(digits).filter((id): id is string => Boolean(id)) : [];
  return { accessToken: token, advertiserIds: [...new Set(ids)].slice(0, 100) };
}

export interface TikTokAdvertiser { advertiserId: string; name: string; currency: string; timeZone: string | null }

/** Advertisers' names, currencies and time zones (advertiser/info). */
export function parseAdvertisers(raw: unknown): TikTokAdvertiser[] {
  return listOf(raw).flatMap(item => {
    const row = (item ?? {}) as Record<string, unknown>;
    const advertiserId = digits(row.advertiser_id), currency = currencyOf(row.currency);
    if (!advertiserId || !currency) return [];
    return [{ advertiserId, currency, name: cleanText(row.name, 200) ?? `TikTok advertiser ${advertiserId}`, timeZone: timeZoneOf(row.timezone) ?? timeZoneOf(row.display_timezone) }];
  });
}

/** The report windows for a date range, each at most TIKTOK_MAX_DAYS long, oldest first. */
export function reportWindows(window: { since: string; until: string }) {
  const day = 86_400_000, start = Date.parse(`${window.since}T00:00:00Z`), end = Date.parse(`${window.until}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) throw new Error("Invalid date range.");
  const windows: Array<{ since: string; until: string }> = [];
  for (let from = start; from <= end; from += TIKTOK_MAX_DAYS * day) {
    const to = Math.min(end, from + (TIKTOK_MAX_DAYS - 1) * day);
    windows.push({ since: new Date(from).toISOString().slice(0, 10), until: new Date(to).toISOString().slice(0, 10) });
  }
  return windows;
}

/** The daily campaign report's query (arrays are sent as JSON strings, as TikTok expects). Read-only. */
export function reportQuery(advertiserId: string, window: { since: string; until: string }, page: number) {
  if (!/^\d{1,25}$/.test(advertiserId) || !/^\d{4}-\d{2}-\d{2}$/.test(window.since) || !/^\d{4}-\d{2}-\d{2}$/.test(window.until)) throw new Error("Invalid report request.");
  return new URLSearchParams({
    advertiser_id: advertiserId, report_type: "BASIC", data_level: "AUCTION_CAMPAIGN",
    dimensions: JSON.stringify(["campaign_id", "stat_time_day"]), metrics: JSON.stringify(["campaign_name", "spend", "impressions", "clicks"]),
    start_date: window.since, end_date: window.until, page: String(page), page_size: String(TIKTOK_PAGE_SIZE),
  });
}

/** "12.34" (major units, as TikTok sends spend) → 1234; null when it is not a plain non-negative amount. */
export function tiktokSpendToMinor(value: unknown): number | null {
  const text = typeof value === "number" && Number.isFinite(value) ? String(value) : value ?? "0";
  if (typeof text !== "string" || !/^\d{1,13}(\.\d{1,6})?$/.test(text)) return null;
  const minor = Math.round(Number(text) * 100);
  return Number.isSafeInteger(minor) ? minor : null;
}

/** One page of the daily campaign report to rows in the same shape as Meta's and Google's. */
export function parseReport(raw: unknown): InsightRow[] {
  return listOf(raw).slice(0, 10_000).flatMap((item): InsightRow[] => {
    const row = (item ?? {}) as { dimensions?: Record<string, unknown>; metrics?: Record<string, unknown> };
    const campaignId = digits(row.dimensions?.campaign_id);
    const rawDay = typeof row.dimensions?.stat_time_day === "string" ? row.dimensions.stat_time_day.slice(0, 10) : "";
    const day = /^\d{4}-\d{2}-\d{2}$/.test(rawDay) && Number.isFinite(Date.parse(`${rawDay}T00:00:00Z`)) ? rawDay : null;
    const spendMinor = tiktokSpendToMinor(row.metrics?.spend);
    if (!campaignId || !day || spendMinor === null) return [];
    return [{ campaignId, campaignName: cleanText(row.metrics?.campaign_name, 300), adsetId: null, adId: null, day, spendMinor, impressions: whole(row.metrics?.impressions), clicks: whole(row.metrics?.clicks) }];
  });
}

/** Whether TikTok says there are more pages after this one. */
export function hasMorePages(raw: unknown) {
  const data = dataOf(raw) as { page_info?: { page?: unknown; total_page?: unknown } } | undefined;
  const page = Number(data?.page_info?.page), total = Number(data?.page_info?.total_page);
  return Number.isInteger(page) && Number.isInteger(total) && page < total;
}

/** The key a TikTok campaign's leads are grouped by: its name, the same rule as lead capture; its ID when it has no name. */
export const tiktokCampaignKey = (name: string | null, id: string) => campaignKey(name) ?? `tiktok campaign ${id}`;

/** Each TikTok campaign once, by its newest name, with its key. */
export function tiktokCampaigns(rows: InsightRow[]) {
  const campaigns = new Map<string, { campaignId: string; name: string | null; day: string }>();
  for (const row of rows) {
    const current = campaigns.get(row.campaignId);
    if (!current || (row.campaignName && row.day >= current.day)) campaigns.set(row.campaignId, { campaignId: row.campaignId, name: row.campaignName ?? current?.name ?? null, day: row.day });
  }
  return [...campaigns.values()].map(item => ({ campaignId: item.campaignId, name: item.name, key: tiktokCampaignKey(item.name, item.campaignId) }));
}

/** What to add to an ad's URL parameters in TikTok Ads Manager, so each lead carries its campaign's name. */
export const TIKTOK_URL_PARAMETERS = "utm_source=tiktok&utm_medium=paid&utm_campaign=__CAMPAIGN_NAME__";
