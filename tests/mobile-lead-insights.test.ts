import assert from "node:assert/strict";
import { test } from "node:test";
import { mobileLeadInsightsSchema, toMobileLeadInsights, type LeadInsightsSource } from "../src/modules/mobile/lead-insights";

const source: LeadInsightsSource = {
  companyId: "11111111-1111-4111-8111-111111111111",
  score: 70.4,
  suggestions: [
    { severity: "LOW", title: "Complete the qualification", detail: "Timeline is missing.", actions: [{ kind: "OPEN_SECTION" }] },
    { severity: "HIGH", title: "Follow up after the viewing", detail: "She wants a second viewing with family.", actions: [{ kind: "WHATSAPP_DRAFT" }] },
  ],
  lead: { preferredLocation: "Yas Island", budgetMin: 2250000, budgetMax: 3230000 },
  property: {
    reviewed: 22,
    matches: [{
      property: { id: "22222222-2222-4222-8222-222222222222", propertyReference: "DEMO-P-023", project: { projectName: "Marisol Yas Gardens" }, bedrooms: 3, community: "Yas Island" },
      listing: { askingPriceMinor: "281000000", currency: "AED" },
    }],
  },
  canAnalyze: false, lastChangedAt: null, analysis: null, viewing: null,
};

test("GET /api/mobile/leads/[leadId]/insights: the most pressing suggestion, the score and the best match", () => {
  const view = toMobileLeadInsights(source);
  assert.deepEqual(mobileLeadInsightsSchema.parse(view), view);
  assert.equal(view.score, 70);
  assert.deepEqual(view.nextStep, { title: "Follow up after the viewing", detail: "She wants a second viewing with family.", severity: "HIGH", message: true });
  assert.deepEqual(view.match, {
    reviewed: 22, matched: 1,
    best: { propertyId: "22222222-2222-4222-8222-222222222222", price: "AED 2,810,000", title: "Marisol Yas Gardens · DEMO-P-023", reason: "In budget · Yas Island · 3 beds" },
  });
});

test("insights say nothing they do not know: no score, no suggestion, no inventory access", () => {
  const view = toMobileLeadInsights({ ...source, score: null, suggestions: [], property: null });
  assert.deepEqual(mobileLeadInsightsSchema.parse(view), view);
  assert.equal(view.score, null);
  assert.equal(view.nextStep, null);
  assert.equal(view.match, null);
  const none = toMobileLeadInsights({ ...source, property: { reviewed: 30, matches: [] } });
  assert.deepEqual(none.match, { reviewed: 30, matched: 0, best: null });
  const noBudget = toMobileLeadInsights({ ...source, lead: { preferredLocation: null, budgetMin: null, budgetMax: null } });
  assert.equal(noBudget.match?.best?.reason, "Yas Island · 3 beds");
});
