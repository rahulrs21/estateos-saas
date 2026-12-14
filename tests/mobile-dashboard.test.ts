import assert from "node:assert/strict";
import { test } from "node:test";
import { fillVolumeSeries, shareSlices } from "../src/modules/dashboard/dashboard-model";
import { mobileDashboardRange, mobileDashboardSchema, toMobileDashboard, type DashboardSource } from "../src/modules/mobile/dashboard";

const company = "11111111-1111-4111-8111-111111111111";
const period = { label: "Last 7 days", versus: "previous 7 days" };

/** The web's loadDashboard result, built with the web's own helpers. */
function source(overrides: Partial<DashboardSource> = {}): DashboardSource {
  return {
    from: "2026-12-08", to: "2026-12-14", bucket: "day",
    leads: { status: "ok", data: {
      summary: { totalLeads: 67, wonLeads: 2, leadToWonPercent: 3, overdueFollowUps: 1 },
      change: { leads: { direction: "up", percent: 12 }, won: { direction: "new" } },
      volume: fillVolumeSeries([{ label: "2026-12-10", count: 5 }, { label: "2026-12-12", count: 9 }], "2026-12-08", "2026-12-14", "day"),
      sources: shareSlices([{ label: "WhatsApp", count: 40 }, { label: "Meta Lead Ads", count: 20 }, { label: "Website", count: 7 }]),
      stages: [{ label: "New", count: 30 }, { label: "Negotiation", count: 3 }],
    } },
    pipeline: { status: "ok", data: { negotiation: 3, openLeads: 66 } },
    tasks: { status: "ok", data: { overdue: 1, dueToday: 0, dueNext7Days: 0, truncated: false } },
    activity: { status: "ok", data: [{ id: "a1", title: "Lead created", tone: "lead", leadId: "l1", leadName: "Layla", actor: "Rahul", createdAt: "2026-12-14T08:00:00.000Z" }] },
    ...overrides,
  };
}

test("the mobile dashboard carries the web dashboard's figures in the shape the app checks", () => {
  const view = toMobileDashboard(company, "7d", "COMPANY", source(), period);
  assert.deepEqual(mobileDashboardSchema.parse(view), view);
  assert.equal(view.leads.status, "ok");
  if (view.leads.status !== "ok") return;
  assert.equal(view.leads.data.total, 67);
  assert.equal(view.leads.data.volume.length, 7, "every day of the period is present");
  assert.deepEqual(view.leads.data.sources.slices.map(slice => slice.label), ["WhatsApp", "Meta Lead Ads", "Website"]);
  assert.deepEqual(view.leads.data.change, { leads: { direction: "up", percent: 12 }, won: { direction: "new" } });
});

test("a section that failed on the web fails on its own in the app", () => {
  const view = toMobileDashboard(company, "30d", "ASSIGNED_TO_YOU", source({
    pipeline: { status: "error", message: "Pipeline figures could not be loaded." },
    activity: { status: "error", message: "Recent activity could not be loaded." },
  }), period);
  assert.deepEqual(view.pipeline, { status: "error", message: "Pipeline figures could not be loaded." });
  assert.equal(view.leads.status, "ok");
  assert.equal(view.scope, "ASSIGNED_TO_YOU");
  assert.deepEqual(mobileDashboardSchema.parse(view), view);
});

test("only known ranges are accepted; anything else is 30 days", () => {
  for (const range of ["today", "7d", "30d", "90d", "1y"]) assert.equal(mobileDashboardRange(range), range);
  for (const range of [undefined, "", "custom", "365d", 7]) assert.equal(mobileDashboardRange(range), "30d");
});
