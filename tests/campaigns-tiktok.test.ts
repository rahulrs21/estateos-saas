import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TIKTOK_MAX_DAYS, TIKTOK_URL_PARAMETERS, hasMorePages, parseAdvertisers, parseReport, parseTokenExchange, reportQuery, reportWindows, tiktokCampaignKey, tiktokCampaigns, tiktokFailure,
  tiktokNeedsReconnect, tiktokSpendToMinor,
} from "../src/modules/campaigns/tiktok-ads";
import { campaignDays } from "../src/modules/campaigns/meta-insights";
import { campaignKey } from "../src/modules/lead-capture/attribution";

// Phase 7F.4b: TikTok ad spend (docs/CAMPAIGNS_PLAN.md). Fictional advertisers only; nothing contacts TikTok.

test("Phase 7F.4b: TikTok's answers are success only with code 0; authorization errors mean connect again", () => {
  assert.equal(tiktokFailure({code: 0, message: "OK", data: {}}), null);
  assert.deepEqual(tiktokFailure({code: 40105, message: "Access token has expired"}), {code: "40105", message: "Access token problem"});
  assert.equal(tiktokFailure(null)!.code, "NO_ANSWER");
  assert.equal(tiktokNeedsReconnect("40105"), true);
  assert.equal(tiktokNeedsReconnect("40002"), true);
  assert.equal(tiktokNeedsReconnect("50000"), false, "a TikTok outage is retried, not a reconnect");
});

test("Phase 7F.4b: the token exchange gives the token and the authorized advertisers, validated", () => {
  assert.deepEqual(parseTokenExchange({code: 0, data: {access_token: "a".repeat(40), advertiser_ids: ["7012345678901234567", "7012345678901234567", "x"], scope: [4]}}),
    {accessToken: "a".repeat(40), advertiserIds: ["7012345678901234567"]});
  assert.equal(parseTokenExchange({code: 0, data: {access_token: "short"}}), null);
  assert.deepEqual(parseAdvertisers({code: 0, data: {list: [
    {advertiser_id: "7012345678901234567", name: "Faza Home TikTok", currency: "AED", timezone: "Asia/Dubai"},
    {advertiser_id: 7012345678901234, currency: "USD", display_timezone: "Etc/GMT"},
    {advertiser_id: "bad", currency: "AED"},
  ]}}).map(item => [item.advertiserId, item.name, item.currency, item.timeZone]),
  [["7012345678901234567", "Faza Home TikTok", "AED", "Asia/Dubai"], ["7012345678901234", "TikTok advertiser 7012345678901234", "USD", "Etc/GMT"]]);
});

test("Phase 7F.4b: a 90-day read is split into windows TikTok accepts; the report is read-only and validated", () => {
  const windows = reportWindows({since: "2026-09-05", until: "2026-12-03"});
  assert.deepEqual(windows, [{since: "2026-09-05", until: "2026-10-04"}, {since: "2026-10-05", until: "2026-11-03"}, {since: "2026-11-04", until: "2026-12-03"}]);
  assert.ok(windows.every(item => (Date.parse(item.until) - Date.parse(item.since)) / 86_400_000 + 1 <= TIKTOK_MAX_DAYS));
  assert.deepEqual(reportWindows({since: "2026-12-01", until: "2026-12-03"}), [{since: "2026-12-01", until: "2026-12-03"}]);
  const query = reportQuery("7012345678901234567", {since: "2026-12-01", until: "2026-12-03"}, 2);
  assert.equal(query.get("data_level"), "AUCTION_CAMPAIGN");
  assert.deepEqual(JSON.parse(query.get("dimensions")!), ["campaign_id", "stat_time_day"]);
  assert.deepEqual(JSON.parse(query.get("metrics")!), ["campaign_name", "spend", "impressions", "clicks"]);
  assert.equal(query.get("page"), "2");
  assert.throws(() => reportQuery("1 OR 1", {since: "2026-12-01", until: "2026-12-03"}, 1));
});

test("Phase 7F.4b: spend becomes minor units, rows are added up per campaign and day, campaigns grouped by name", () => {
  assert.equal(tiktokSpendToMinor("29.76"), 2976);
  assert.equal(tiktokSpendToMinor(12.5), 1250);
  assert.equal(tiktokSpendToMinor("-1"), null);
  const page = {code: 0, data: {list: [
    {dimensions: {campaign_id: "1800000000000001", stat_time_day: "2026-12-02 00:00:00"}, metrics: {campaign_name: "Marina_Launch", spend: "100.50", impressions: "1500", clicks: "30"}},
    {dimensions: {campaign_id: "1800000000000001", stat_time_day: "2026-12-02 00:00:00"}, metrics: {campaign_name: "Marina_Launch", spend: "9.50", impressions: "100", clicks: "2"}},
    {dimensions: {campaign_id: "1800000000000002", stat_time_day: "2026-12-03"}, metrics: {spend: "5"}},
    {dimensions: {campaign_id: "x", stat_time_day: "2026-12-03"}, metrics: {spend: "5"}},
  ], page_info: {page: 1, page_size: 1000, total_number: 4, total_page: 2}}};
  const rows = parseReport(page);
  assert.equal(rows.length, 3);
  assert.deepEqual(campaignDays(rows).map(row => [row.campaignId, row.day, row.spendMinor, row.impressions, row.clicks]),
    [["1800000000000001", "2026-12-02", 11000, 1600, 32], ["1800000000000002", "2026-12-03", 500, null, null]]);
  assert.equal(hasMorePages(page), true);
  assert.equal(hasMorePages({code: 0, data: {list: [], page_info: {page: 2, total_page: 2}}}), false);
  assert.deepEqual(tiktokCampaigns(rows).map(item => [item.campaignId, item.key]), [["1800000000000001", "marina launch"], ["1800000000000002", "tiktok campaign 1800000000000002"]]);
  assert.equal(tiktokCampaignKey("Marina Launch", "1"), campaignKey("marina-launch"), "the same key as a lead tagged utm_campaign=__CAMPAIGN_NAME__");
  assert.equal(TIKTOK_URL_PARAMETERS, "utm_source=tiktok&utm_medium=paid&utm_campaign=__CAMPAIGN_NAME__");
});
