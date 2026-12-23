import assert from "node:assert/strict";
import { test } from "node:test";
import { NEXT_ACTION_TYPES, type LeadAnalysisOutput, type ViewingBriefOutput } from "../src/modules/ai/sales/analysis";
import { STALE_DAYS } from "../src/modules/ai/sales/dashboard";
import { LEAD_NEXT_ACTIONS, mobileLeadInsightsSchema, toMobileLeadInsights, type LeadInsightsSource } from "../src/modules/mobile/lead-insights";
import { QUIET_DAYS, QUIET_SHOWN, quietCandidates, quietLeadsSchema, toQuietLeads, type QuietCandidate } from "../src/modules/mobile/quiet-leads";
import { toPipelineSummary } from "../src/modules/mobile/sales-ai";

const property = "22222222-2222-4222-8222-222222222222";
const viewing = "77777777777747778777777777777777";
const written: LeadAnalysisOutput = {
  summary: "A serious buyer.", factorExplanations: [], comparisonNote: "",
  nextActions: [{ title: "Call", reason: "Asked to be called.", actionType: "CALL", urgency: "HIGH" }],
  propertyRecommendations: [
    { propertyId: property.replaceAll("-", ""), whyItFits: "Three bedrooms.", considerations: "" },
    { propertyId: "99999999-9999-4999-8999-999999999999", whyItFits: "Sold since.", considerations: "" },
  ],
  questionsToAsk: ["When do you want to move?"], followUpRecommendation: "Within two days.", caveats: [],
};
const brief: ViewingBriefOutput = { summary: "Second viewing.", clientRequirements: ["3 beds"], propertyHighlights: [], questionsToClarify: [], comparisonNotes: [], watchOuts: [], postViewingMessage: "Hello" };
const stored = (content: unknown) => ({ createdAt: "2026-12-10T08:00:00.000Z", createdBy: "Rahul DXB", content });
const source: LeadInsightsSource = {
  companyId: "11111111111141118111111111111111", score: 70, suggestions: [],
  lead: { preferredLocation: "Yas Island", budgetMin: null, budgetMax: null },
  property: { reviewed: 5, matches: [{ property: { id: property, propertyReference: "DEMO-P-023" }, listing: { askingPriceMinor: "281000000", currency: "AED" } }] },
  canAnalyze: true, lastChangedAt: "2026-12-09T08:00:00.000Z",
  analysis: stored({ schemaVersion: 1, analysis: written, removedReferences: [] }),
  viewing: { id: viewing, property: "DEMO-P-023", scheduledAt: "2026-12-24T08:00:00.000Z", brief: stored({ schemaVersion: 1, brief }) },
};

test("the app knows every action Claude may suggest", () => {
  assert.deepEqual([...LEAD_NEXT_ACTIONS], [...NEXT_ACTION_TYPES]);
});

test("a stored analysis reaches the phone with only properties that still match", () => {
  const view = toMobileLeadInsights(source);
  assert.deepEqual(mobileLeadInsightsSchema.parse(view), view);
  assert.deepEqual(view.analysis?.properties, [{ propertyId: property, title: "DEMO-P-023", price: "AED 2,810,000", why: "Three bedrooms." }]);
  assert.equal(view.analysis?.outdated, false);
  assert.equal(view.viewing?.id, "77777777-7777-4777-8777-777777777777");
  assert.deepEqual(view.viewing?.brief?.requirements, ["3 beds"]);
  assert.ok(!JSON.stringify(view).includes("postViewingMessage"), "only what the phone shows is sent");
});

test("an analysis older than the lead's last change says so", () => {
  assert.equal(toMobileLeadInsights({ ...source, lastChangedAt: "2026-12-11T08:00:00.000Z" }).analysis?.outdated, true);
});

test("no inventory access means no recommended properties, and unreadable content is no result", () => {
  assert.deepEqual(toMobileLeadInsights({ ...source, property: null }).analysis?.properties, []);
  const view = toMobileLeadInsights({ ...source, analysis: stored({ old: true }), viewing: { ...source.viewing!, brief: stored(null) } });
  assert.equal(view.analysis, null);
  assert.equal(view.viewing?.brief, null);
});

test("the app still reads insights from a server without the AI fields", () => {
  const { canAnalyze, analysis, viewing: next, ...older } = toMobileLeadInsights(source);
  void canAnalyze; void analysis; void next;
  const view = mobileLeadInsightsSchema.parse(older);
  assert.deepEqual([view.canAnalyze, view.analysis, view.viewing], [false, null, null]);
});

test("a stored pipeline summary reads like a new one", () => {
  const summary = { headline: "Steady.", observations: ["12 open leads"], suggestedFocus: [], dataLimitations: [] };
  assert.deepEqual(toPipelineSummary({ id: "s1", createdAt: "2026-12-10T08:00:00.000Z", content: { schemaVersion: 1, summary, unverifiedFigures: [], scope: "Whole company", metricsAsOf: "x" } }),
    { id: "s1", createdAt: "2026-12-10T08:00:00.000Z", summary, unverifiedFigures: [], scope: "Whole company" });
  assert.equal(toPipelineSummary({ id: "s1", createdAt: "x", content: {} }), null);
});

const now = Date.parse("2026-12-23T08:00:00.000Z");
const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
const lead = (id: string, overrides: Partial<QuietCandidate> = {}): QuietCandidate => ({
  id, name: id, status: "QUALIFIED", stage: "Qualified", priority: "NORMAL", assignee: null, createdAt: ago(60), updatedAt: ago(30), followUpAt: null, ...overrides,
});

test("quiet leads follow the web's stale rule and leave out closed, planned, new and recently contacted ones", () => {
  assert.equal(QUIET_DAYS, STALE_DAYS);
  const leads = [
    lead("quiet"), lead("urgent", { priority: "URGENT", updatedAt: ago(50) }), lead("newer", { updatedAt: ago(15) }), lead("won", { status: "WON" }),
    lead("planned", { followUpAt: ago(-2) }), lead("fresh", { createdAt: ago(3), updatedAt: ago(3) }), lead("noted"), lead("missed", { followUpAt: ago(20), updatedAt: ago(40) }),
  ];
  assert.deepEqual(quietCandidates(leads, new Set(["noted"]), now).map(item => item.id), ["urgent", "newer", "quiet", "missed"]);
});

test("the days count from the last recorded activity, and a contact missed by the first read drops the lead", () => {
  const checked = [
    { lead: lead("a"), lastActivityAt: ago(16) }, { lead: lead("b"), lastActivityAt: ago(2) }, { lead: lead("c"), lastActivityAt: null },
    { lead: lead("d"), lastActivityAt: ago(45) }, { lead: lead("e"), lastActivityAt: null },
  ];
  const view = toQuietLeads("c1", checked, now);
  assert.deepEqual(quietLeadsSchema.parse(view), view);
  assert.equal(view.leads.length, QUIET_SHOWN);
  assert.deepEqual(view.leads.map(item => [item.id, item.quietDays]), [["a", 16], ["c", 30], ["d", 30]]);
});
