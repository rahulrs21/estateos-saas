import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignDeals, daysText, dealCount, dealReport, dealRevenue, dealSummary, reportPeriod, returnPerDirham, sumCampaignDeals, valueLines } from "../src/modules/deals/insights";

// Phase 9 D4.1: what deals add up to (docs/DEALS_PLAN.md). Amounts are fils.

test("the dashboard keeps sales and rent apart, and counts deals together", () => {
  const summary = dealSummary([
    { kind: "SALE", open_count: 2, open_value: "350000000", won_count: 1, won_value: "200000000", won_before: 1, soon: 1, overdue: 0, approvals: 1 },
    { kind: "RENTAL", open_count: 1, open_value: "12000000", won_count: 0, won_value: "0", won_before: 2, soon: 0, overdue: 1, approvals: 0 },
  ]);
  assert.equal(dealCount(summary.open), 3);
  assert.deepEqual(valueLines(summary.open), ["AED 3,500,000 in sales", "AED 120,000 a year in rent"]);
  assert.deepEqual(valueLines(summary.won), ["AED 2,000,000 in sales"], "a kind without deals is not mentioned");
  assert.deepEqual([summary.wonBefore, summary.soon, summary.overdue, summary.approvals], [3, 1, 1, 1]);
});

test("no rows, or rows that make no sense, are nothing", () => {
  for (const rows of [undefined, null, "x", [], [null], [{ kind: "SALE", open_count: -1, open_value: "abc", won_count: 1.5 }]]) {
    const summary = dealSummary(rows);
    assert.equal(dealCount(summary.open) + dealCount(summary.won) + summary.soon, 0); assert.deepEqual(valueLines(summary.open), []);
  }
});

test("a report covers the last 30 days unless it is given dates that make sense", () => {
  const today = "2026-12-30", usual = { from: "2026-12-01", to: today, bucket: "day" };
  assert.deepEqual(reportPeriod(undefined, "", today), { ...usual, problem: null });
  assert.deepEqual(reportPeriod("2026-10-01", "2026-12-30", today), { from: "2026-10-01", to: today, bucket: "week", problem: null });
  assert.deepEqual(reportPeriod("2026-01-01", undefined, today), { from: "2026-01-01", to: today, bucket: "month", problem: null });
  assert.deepEqual(reportPeriod(undefined, "2026-11-30", today), { from: "2026-11-01", to: "2026-11-30", bucket: "day", problem: null });
  assert.equal(reportPeriod("2025-12-30", "2026-12-30", today).problem, null, "366 days is allowed");
  for (const [from, to] of [["2025-12-29", "2026-12-30"], ["2026-12-30", "2026-12-01"], ["2026-13-01", ""], ["2026-02-30", ""], ["soon", ""], [["2026-12-01"], ""]] as const) {
    const { problem, ...period } = reportPeriod(from, to, today);
    assert.deepEqual(period, usual); assert.match(problem ?? "", /Showing the last 30 days/);
  }
});

test("the report adds up won deals by kind, period, reason and agent", () => {
  const report = dealReport({
    kinds: [{ deal_type: "READY_SALE", won_count: 2, won_value: "500000000", lost_count: 1, won_days: "61.2" }, { deal_type: "OFF_PLAN_SALE", won_count: 1, won_value: "100000000", lost_count: 0, won_days: "10" }, { deal_type: "RENTAL", won_count: 1, won_value: "12000000", lost_count: 1, won_days: "0.3" }],
    volume: [{ bucket: "2026-12-14", sales: 3, sales_value: "600000000", rentals: 1, rentals_value: "12000000" }],
    reasons: [{ reason: "PRICE_NOT_AGREED", count: 1 }, { reason: null, count: 1 }],
    agents: [{ membership_id: "m1", name: "Aisha", sales: 3, sales_value: "600000000", rentals: 1, rentals_value: "12000000" }],
  }, { from: "2026-12-09", to: "2026-12-22", bucket: "week" });
  assert.deepEqual(report.won, { sales: { count: 3, value: 600000000 }, rentals: { count: 1, value: 12000000 } });
  assert.equal(report.lost, 2); assert.equal(report.days, 18, "(61.2 + 10 + 0.3) / 4");
  assert.deepEqual(report.kinds.map(row => [row.type, row.count, row.days]), [["OFF_PLAN_SALE", 1, 10], ["READY_SALE", 2, 31], ["RENTAL", 1, 0]]);
  assert.deepEqual(report.volume.map(point => [point.date, point.sales, point.rentals]), [["2026-12-07", 0, 0], ["2026-12-14", 3, 1], ["2026-12-21", 0, 0]], "quiet weeks are shown too");
  assert.deepEqual(report.reasons, [{ label: "Price not agreed", count: 1 }, { label: "No reason given", count: 1 }]);
  assert.equal(report.agents[0].name, "Aisha");
});

test("a report without deals has no average", () => {
  const report = dealReport({ kinds: null, volume: null, reasons: null, agents: null }, { from: "2026-12-01", to: "2026-12-02", bucket: "day" });
  assert.equal(report.days, null); assert.equal(report.volume.length, 2); assert.equal(report.kinds.length, 3);
  assert.deepEqual([daysText(null), daysText(0), daysText(1), daysText(45)], ["—", "Same day", "1 day", "45 days"]);
});

test("the plan's example: AED 5,000 spent and AED 40,000 earned is AED 8 for each AED 1", () => {
  assert.equal(returnPerDirham(4000000, [{ currency: "AED", amountMinor: 500000 }]), 800);
  assert.equal(returnPerDirham(0, [{ currency: "AED", amountMinor: 500000 }]), 0);
  assert.equal(returnPerDirham(4000000, []), null);
  assert.equal(returnPerDirham(4000000, [{ currency: "AED", amountMinor: 0 }]), null);
  assert.equal(returnPerDirham(4000000, [{ currency: "USD", amountMinor: 500000 }]), null, "never converted");
  assert.equal(returnPerDirham(4000000, [{ currency: "AED", amountMinor: 500000 }, { currency: "USD", amountMinor: 1 }]), null);
});

test("campaigns' deals are read by key and added up", () => {
  const deals = campaignDeals([
    { key: "marina", won_sales: 1, won_sales_value: "200000000", won_rentals: 0, won_rentals_value: "0", open_sales: 0, open_sales_value: "0", open_rentals: 1, open_rentals_value: "9000000", earned: "4000000", received: "1000000", without_fee: 0 },
    { key: "palm", won_sales: 1, won_sales_value: "100000000", won_rentals: 1, won_rentals_value: "8000000", open_sales: 0, open_sales_value: "0", open_rentals: 0, open_rentals_value: "0", earned: null, received: null, without_fee: 2 },
    { key: "" }, { key: 5 },
  ]);
  assert.equal(deals.size, 2);
  const total = sumCampaignDeals([deals.get("marina"), deals.get("palm"), deals.get("unknown")]);
  assert.deepEqual([total.earned, total.received, total.withoutFee, dealCount(total.won), dealCount(total.open)], [4000000, 1000000, 2, 3, 1]);
  assert.deepEqual(total.won, { sales: { count: 2, value: 300000000 }, rentals: { count: 1, value: 8000000 } });
  assert.deepEqual(sumCampaignDeals([]), { won: { sales: { count: 0, value: 0 }, rentals: { count: 0, value: 0 } }, open: { sales: { count: 0, value: 0 }, rentals: { count: 0, value: 0 } }, earned: 0, received: 0, withoutFee: 0 });
  assert.deepEqual(dealRevenue(null), { earned: 0, received: 0, withoutFee: 0 });
});
