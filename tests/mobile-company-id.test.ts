import assert from "node:assert/strict";
import { test } from "node:test";
import { toMobileDashboard } from "../src/modules/mobile/dashboard";
import { toMobileInboxList } from "../src/modules/mobile/inbox";
import { toMobileInventoryList } from "../src/modules/mobile/inventory";
import { toMobileLeadInsights } from "../src/modules/mobile/lead-insights";
import { toMobileTasks } from "../src/modules/mobile/tasks";

/*
 * The app checks that each response belongs to the company /api/me named, which sends the ID in
 * dashed form. SQL Connect hands the server the same ID without dashes; every mobile response must
 * still say the dashed form, or the app refuses the data as "changed on another device".
 */
const raw = "11111111111141118111111111111111";
const dashed = "11111111-1111-4111-8111-111111111111";

test("mobile responses name the company in the same form as /api/me", () => {
  assert.equal(toMobileTasks(raw, { followUps: [], workTasks: [], role: "AGENT" }).companyId, dashed);
  assert.equal(toMobileInboxList(raw, { conversations: [], nextCursor: null, view: "ALL", role: "AGENT" }).companyId, dashed);
  assert.equal(toMobileInventoryList({ companyId: raw, view: "properties", page: 1, properties: { rows: [], total: 0, hasNext: false }, listings: { rows: [], total: 0, hasNext: false } }).companyId, dashed);
  assert.equal(toMobileLeadInsights({ companyId: raw, score: null, suggestions: [], lead: { preferredLocation: null, budgetMin: null, budgetMax: null }, property: null, canAnalyze: false, lastChangedAt: null, analysis: null, viewing: null }).companyId, dashed);
  const section = { status: "error" as const, message: "x" };
  assert.equal(toMobileDashboard(raw, "30d", "COMPANY", { from: "2026-11-16", to: "2026-12-15", bucket: "day", leads: section, pipeline: section, tasks: section, activity: section }, { label: "Last 30 days", versus: "previous 30 days" }).companyId, dashed);
});
