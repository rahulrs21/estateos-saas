import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CLIENTS_QUERY, CUSTOMER_QUERY, GOOGLE_FINAL_URL_SUFFIX, formatCustomerId, googleCampaignKey, googleCampaigns, microsToMinor, nextPageToken, parseAccessibleCustomers, parseClients,
  parseCustomer, parseSpend, spendQuery,
} from "../src/modules/campaigns/google-ads";
import { campaignDays } from "../src/modules/campaigns/meta-insights";
import { campaignKey } from "../src/modules/lead-capture/attribution";

// Phase 7F.4a: Google Ads spend (docs/CAMPAIGNS_PLAN.md). Fictional accounts only; nothing contacts Google.

test("Phase 7F.4a: the accounts a sign-in can open are read from Google's answers, validated", () => {
  assert.deepEqual(parseAccessibleCustomers({resourceNames: ["customers/1234567890", "customers/1234567890", "customers/abc", "accounts/5", 7]}), ["1234567890"]);
  assert.deepEqual(parseAccessibleCustomers(null), []);
  assert.deepEqual(parseCustomer({results: [{customer: {id: "1234567890", descriptiveName: "Marina Realty", currencyCode: "AED", timeZone: "Asia/Dubai", manager: false, testAccount: true}}]}),
    {customerId: "1234567890", name: "Marina Realty", currency: "AED", timeZone: "Asia/Dubai", manager: false, test: true, loginCustomerId: null});
  assert.equal(parseCustomer({results: [{customer: {id: "1234567890", currencyCode: "aed"}}]}), null, "a currency Google did not send as a code");
  assert.equal(parseCustomer({results: []}), null);
  assert.equal(parseCustomer({results: [{customer: {id: "1234567890", currencyCode: "USD"}}]})!.name, "Google Ads 123-456-7890", "an unnamed account is named by its ID");
  assert.deepEqual(parseClients({results: [
    {customerClient: {id: "2222222222", descriptiveName: "Client one", currencyCode: "AED", timeZone: "Asia/Dubai", manager: false}},
    {customerClient: {id: "3333333333", descriptiveName: "Sub-manager", currencyCode: "AED", manager: true}},
    {customerClient: {id: "9999999999", descriptiveName: "Itself", currencyCode: "AED", manager: false}},
  ]}, "9999999999").map(item => [item.customerId, item.loginCustomerId]), [["2222222222", "9999999999"]], "a manager's own client accounts, reached through it");
  assert.match(CUSTOMER_QUERY, /^SELECT .* FROM customer LIMIT 1$/);
  assert.match(CLIENTS_QUERY, /^SELECT .* FROM customer_client WHERE /);
  assert.equal(formatCustomerId("1234567890"), "123-456-7890");
});

test("Phase 7F.4a: the spend query reads only campaign cost per day for validated dates", () => {
  assert.equal(spendQuery({since: "2026-09-02", until: "2026-11-30"}),
    "SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks FROM campaign WHERE segments.date BETWEEN '2026-09-02' AND '2026-11-30'");
  assert.throws(() => spendQuery({since: "2026-09-02' OR 1=1 --", until: "2026-11-30"}), "nothing but dates reaches the query");
  assert.throws(() => spendQuery({since: "2026-12-01", until: "2026-11-30"}));
  assert.ok(!/\b(mutate|INSERT|UPDATE|DELETE)\b/i.test(spendQuery({since: "2026-11-01", until: "2026-11-30"})), "read-only");
});

test("Phase 7F.4a: cost in micros becomes minor units; rows that do not validate are left out", () => {
  assert.equal(microsToMinor("29760000"), 2976, "AED 29.76");
  assert.equal(microsToMinor("4999"), 0, "under half a fil rounds down");
  assert.equal(microsToMinor("5000"), 1);
  assert.equal(microsToMinor(undefined), 0, "no cost reported is zero");
  assert.equal(microsToMinor("-100"), null);
  assert.equal(microsToMinor("1.5"), null);
  const rows = parseSpend({results: [
    {campaign: {id: "111", name: "Marina Launch"}, metrics: {costMicros: "12500000", impressions: "900", clicks: "31"}, segments: {date: "2026-11-29"}},
    {campaign: {id: "111", name: "Marina Launch"}, metrics: {costMicros: "2500000", impressions: "100", clicks: "4"}, segments: {date: "2026-11-29"}},
    {campaign: {id: "222", name: "Palm <b>Villas</b>"}, metrics: {costMicros: "1000000"}, segments: {date: "2026-11-30"}},
    {campaign: {id: "x"}, metrics: {costMicros: "1"}, segments: {date: "2026-11-30"}},
    {campaign: {id: "333"}, metrics: {costMicros: "1"}, segments: {date: "30/11/2026"}},
  ], nextPageToken: "page-2"});
  assert.equal(rows.length, 3);
  assert.deepEqual(campaignDays(rows).map(row => [row.campaignId, row.day, row.spendMinor, row.impressions, row.clicks]),
    [["111", "2026-11-29", 1500, 1000, 35], ["222", "2026-11-30", 100, null, null]], "added up per campaign and day");
  assert.equal(nextPageToken({nextPageToken: "page-2"}), "page-2");
  assert.equal(nextPageToken({}), null);
});

test("Phase 7F.4a: Google campaigns are grouped by name like leads, or by ID when they have none", () => {
  const rows = parseSpend({results: [
    {campaign: {id: "111", name: "Old name"}, metrics: {costMicros: "1"}, segments: {date: "2026-11-01"}},
    {campaign: {id: "111", name: "Marina_Launch"}, metrics: {costMicros: "1"}, segments: {date: "2026-11-02"}},
    {campaign: {id: "444"}, metrics: {costMicros: "1"}, segments: {date: "2026-11-02"}},
  ]});
  assert.deepEqual(googleCampaigns(rows), [{campaignId: "111", name: "Marina_Launch", key: "marina launch"}, {campaignId: "444", name: null, key: "google campaign 444"}], "the newest name");
  assert.equal(googleCampaignKey("Marina Launch", "111"), campaignKey("marina-launch"), "the same key as a lead tagged utm_campaign=marina-launch");
  assert.equal(GOOGLE_FINAL_URL_SUFFIX, "utm_source=google&utm_medium=cpc&utm_campaign={campaignid}");
  assert.equal(campaignKey("1234567"), "1234567", "a lead tagged with the campaign ID keeps the ID until the sync names it");
});
