import assert from "node:assert/strict";
import test from "node:test";
import { campaignRows, campaignTotals } from "../src/modules/campaigns/model";
import { sourceReport, withSpend } from "../src/modules/lead-capture/source-report";
import {
  CALL_REPORT_PERIODS, callReportQuery, leadReportQuery, mobileCampaignListSchema, mobileCampaignSchema, mobileLeadReportSchema, NO_LEAD_REPORT_FILTERS, reportDates, seesCampaigns,
  toMobileCampaign, toMobileCampaignList, toMobileLeadReport, type LeadReportSource,
} from "../src/modules/mobile/reports";

/** 1 January 2027, 00:30 in Dubai, still 31 December in UTC. */
const newYear = new Date("2026-12-31T20:30:00.000Z");

test("periods are Dubai calendar days, both ends included", () => {
  assert.deepEqual(reportDates("7d", newYear), { from: "2026-12-26", to: "2027-01-01" });
  assert.deepEqual(reportDates("thisMonth", newYear), { from: "2027-01-01", to: "2027-01-01" });
  assert.deepEqual(reportDates("lastMonth", newYear), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(reportDates("1y", newYear), { from: "2026-01-02", to: "2027-01-01" });
});

test("calls and meetings never ask for more than the 92 days the server covers", () => {
  for (const period of [...CALL_REPORT_PERIODS, "1y" as const]) {
    const { from, to } = callReportQuery({ period, agent: null }, newYear);
    assert.ok((Date.parse(to) - Date.parse(from)) / 86_400_000 < 92, period);
  }
});

const origins = sourceReport(
  [{ channel: "META_LEAD_AD", leads: 4, qualified: 2, won: 1 }, { channel: "UNRECORDED", leads: 1, qualified: 0, won: 0 }],
  [{ key: "marina launch", label: "Marina Launch", channel: "META_LEAD_AD", channels: 1, leads: 4, qualified: 2, won: 1 }],
);
const analytics: LeadReportSource & Record<string, unknown> = {
  filters: { from: "2026-12-01", to: "2026-12-07" }, scope: "COMPANY", organizationId: "11111111-1111-4111-8111-111111111111",
  summary: { totalLeads: 5, unassignedLeads: 1, wonLeads: 1, overdueFollowUps: 2, leadToWonPercent: 20 },
  sources: [{ label: "Meta", count: 4 }], stages: [{ label: "New", count: 5 }], byAgent: [{ label: "Sara", count: 4 }],
  volume: [{ label: "2026-12-03", bucket: "2026-12-03", count: 5 }], origins, backfill: { total: 9, channels: [] },
  options: { sources: [], stages: [], agents: [{ id: "22222222-2222-4222-8222-222222222222", label: "Sara" }] },
};

test("the lead report keeps the web's figures and fills quiet days with zero", () => {
  const report = mobileLeadReportSchema.parse(toMobileLeadReport(analytics));
  assert.equal(report.bucket, "day");
  assert.deepEqual(report.volume.map(point => point.count), [0, 0, 5, 0, 0, 0, 0]);
  assert.deepEqual(report.channels.map(row => row.label), ["Meta lead ad", "Not recorded"]);
  assert.equal("backfill" in report, false, "what only the web can do is not sent");
});

test("spend reaches the phone only when the web's report shows it", () => {
  const spend = new Map([["marina launch", [{ currency: "AED", amountMinor: 100_000 }]]]);
  assert.equal(toMobileLeadReport(analytics).campaigns[0]!.spend, null);
  const shown = toMobileLeadReport({ ...analytics, origins: withSpend(origins, spend) }).campaigns[0]!;
  assert.deepEqual([shown.spend, shown.costPerLead], ["AED 1,000", "AED 250"]);
});

test("filters travel under the web report's names", () => {
  assert.deepEqual(leadReportQuery({ ...NO_LEAD_REPORT_FILTERS, period: "thisMonth", agent: "m1" }, newYear), {
    from: "2027-01-01", to: "2027-01-01", assignedMembershipId: "m1", sourceId: null, pipelineStageId: null,
  });
});

test("agents see no campaigns; an unknown role does not either", () => {
  assert.deepEqual(["OWNER", "ADMIN", "MANAGER", "AGENT", ""].map(seesCampaigns), [true, true, true, false, false]);
});

const rows = campaignRows(
  [{ key: "marina launch", id: "c1", name: "Marina Launch", platform: "meta", channel: "META_LEAD_AD", status: "PAUSED", currency: "AED", budget_minor: 500_000, leads: 4, qualified: 2, won: 0 },
    { key: "found", label: "Found", lead_platform: "direct", channel: null, status: null, leads: 1, qualified: 0, won: 0 }],
  [{ key: "marina launch", currency: "AED", amount_minor: 125_050 }, { key: "found", currency: "USD", amount_minor: 10_000 }],
);
const period = { from: "2026-12-01", to: "2026-12-31" };

test("campaign money stays in its currency, and no cost is worked out across currencies", () => {
  const list = mobileCampaignListSchema.parse(toMobileCampaignList({ organization: { id: "o1" }, period, rows, totals: campaignTotals(rows) }));
  assert.equal(list.totals.spend, "AED 1,250.50 + USD 100");
  assert.equal(list.totals.costPerLead, null);
  const [paused, found] = list.campaigns;
  assert.deepEqual([paused!.status, paused!.platform, paused!.channel, paused!.costPerLead, paused!.costPerWon], ["Paused", "Meta", "Meta lead ad", "AED 312.63", null]);
  assert.deepEqual([found!.status, found!.platform], [null, null]);
});

test("a campaign's page leaves out ad platform IDs; one only found in leads has no details", () => {
  const record = {
    startsOn: "2026-12-01", endsOn: null, budgetMinor: 500_000, currency: "AED", ownerName: "Sara", notes: null, metaCampaignId: "120210000000",
    entries: [{ id: "e1", source: "META", spentFrom: "2026-12-01", spentTo: "2026-12-02", amountMinor: 125_050, currency: "AED", note: null }],
  };
  const source = { organization: { id: "o1" }, period, row: rows[0]!, channels: [{ channel: "META_LEAD_AD", leads: 4 }], record };
  const page = mobileCampaignSchema.parse(toMobileCampaign(source));
  assert.equal(page.details?.budget, "AED 5,000");
  assert.deepEqual([page.entries[0]!.amount, page.entries[0]!.source], ["AED 1,250.50", "Meta"]);
  assert.deepEqual(page.channels, [{ label: "Meta lead ad", count: 4 }]);
  assert.equal(JSON.stringify(toMobileCampaign(source)).includes("120210000000"), false);
  assert.equal(toMobileCampaign({ ...source, record: null }).details, null);
});
