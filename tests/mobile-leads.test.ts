import assert from "node:assert/strict";
import { test } from "node:test";
import { canChangeLeadStage, leadStageChoice, leadStageRequest } from "../src/modules/leads/stage-options";
import type { LeadDetailData, LeadListData, LeadPipeline, LeadRecord } from "../src/modules/leads/types";
import { leadBudgetCompact } from "../src/modules/leads/presentation";
import { mobileLeadDetailSchema, mobileLeadListSchema, toMobileLeadDetail, toMobileLeadList } from "../src/modules/mobile/leads";

const company = "11111111-1111-4111-8111-111111111111";
const leadId = "33333333-3333-4333-8333-333333333333";
const member = "44444444-4444-4444-8444-444444444444";
const pipelineId = "55555555-5555-4555-8555-555555555555";
const stage = (n: number, name: string, status: string) => ({ id: `6666666${n}-6666-4666-8666-666666666666`, name, position: n, stageType: "OPEN", status });

const pipeline: LeadPipeline = {
  id: pipelineId, name: "Sales", isDefault: true,
  // Out of order on purpose: options follow `position`.
  stages: [stage(3, "Qualified", "QUALIFIED"), stage(1, "New enquiry", "NEW"), stage(2, "Contacted", "CONTACTED"), stage(4, "Won", "WON"), stage(5, "Lost", "LOST")],
};

const assignee = { id: member, email: "aisha@example.test", role: "AGENT" as const, userProfile: { uid: "uid-aisha", displayName: "Aisha Rahman" } };

const lead: LeadRecord = {
  id: leadId, organizationId: company, fullName: "Omar Haddad", email: "omar@example.test", phone: "+971 50 000 0000",
  source: "Website", status: "CONTACTED", createdAt: "2026-12-01T06:00:00.000Z", updatedAt: "2026-12-02T06:00:00.000Z",
  assignedMembershipId: member, assignedMembership: assignee, pipelineId, pipelineStageId: pipeline.stages[2]!.id,
  pipelineStage: { id: pipeline.stages[2]!.id, name: "Contacted", position: 2, stageType: "OPEN", status: "CONTACTED" },
  propertyType: "Apartment", preferredLocation: "Dubai Marina", budgetMin: 1200000, budgetMax: 1500000, currency: "AED",
  priority: "HIGH", followUpAt: "2026-12-12T08:00:00.000Z", followUpNote: "Send floor plans",
  contactId: "77777777777747778777777777777777",
  contact: { id: "77777777-7777-4777-8777-777777777777", fullName: "Omar Haddad", preferredLanguage: "en", alternatePhone: null, nationality: "Jordan", notes: "private contact note" },
  origin: { channel: "META_LEAD_AD", platform: "facebook", campaignKey: "winter", campaign: "Winter launch" },
};

const workspace = {
  organization: { id: company, name: "ProPixel" }, membership: { id: member, role: "AGENT" as const }, canManageAssignments: false,
  branches: [], assignees: [assignee], pipelines: [pipeline], sources: [], campaigns: [],
};

test("GET /api/mobile/leads carries one page, the filters, and matches the app's schema", () => {
  const data: LeadListData = {
    ...workspace, leads: [lead], total: 31, hasNext: true, metrics: { total: 31, new: 4, qualified: 6, won: 2 },
    filters: { page: 2, pageSize: 25 } as LeadListData["filters"],
  };
  const view = toMobileLeadList(data);
  assert.deepEqual(mobileLeadListSchema.parse(view), view);
  assert.equal(view.companyId, company);
  assert.equal(view.page, 2);
  assert.deepEqual(view.stages.map(entry => entry.name), ["New enquiry", "Contacted", "Qualified", "Won", "Lost"], "stage filters follow pipeline order");
  assert.deepEqual(view.leads[0], {
    id: leadId, name: "Omar Haddad", phone: "+971 50 000 0000", email: "omar@example.test", status: "CONTACTED", stage: "Contacted",
    priority: "HIGH", assignee: { id: member, name: "Aisha Rahman" }, interest: "Apartment · Dubai Marina", budget: "AED 1.2M – 1.5M", location: "Dubai Marina", channel: "META_LEAD_AD",
    campaign: "Winter launch", followUpAt: "2026-12-12T08:00:00.000Z", createdAt: "2026-12-01T06:00:00.000Z", archived: false,
    // The database form (no dashes) comes out dashed, as every mobile id does.
    contactId: "77777777-7777-4777-8777-777777777777",
    topBudget: { amount: 1500000, currency: "AED" },
  });
  assert.ok(!JSON.stringify(view).includes("private contact note"), "contact notes stay on the server");
});

test("GET /api/mobile/leads/[leadId] describes the timeline as the web does and matches the app's schema", () => {
  const data: LeadDetailData = {
    ...workspace, lead,
    activities: [
      { id: "a1", organizationId: company, actorUid: "uid-aisha", kind: "LEAD_STATUS_CHANGED", metadata: { status: "CONTACTED" }, createdAt: "2026-12-02T06:00:00.000Z", actor: { uid: "uid-aisha", displayName: "Aisha Rahman" } },
      { id: "a2", organizationId: company, actorUid: "system", kind: "WEBSITE_LEAD_CAPTURED", note: "  Looking for a 2 bed  ", createdAt: "2026-12-01T06:00:00.000Z" },
      { id: "a3", organizationId: company, actorUid: "uid-aisha", kind: "SOMETHING_NEW", createdAt: "2026-12-01T05:00:00.000Z" },
    ],
    hasMoreActivities: false, activityPage: 1, followUpPage: 1, hasMoreFollowUps: false, followUpTotal: 1,
    followUps: [{ id: "f1", title: "Call back", dueAt: "2026-12-12T08:00:00.000Z", status: "PENDING", assignedUserId: member, assignedUser: { id: member, email: "aisha@example.test", userProfile: { displayName: "Aisha Rahman" } }, createdAt: "2026-12-02T06:00:00.000Z" }],
    enquiry: { message: "Looking for a 2 bed", receivedAt: "2026-12-01T06:00:00.000Z" },
  };
  const view = toMobileLeadDetail(data);
  assert.deepEqual(mobileLeadDetailSchema.parse(view), view);
  assert.equal(view.lead.budget, "AED 1,200,000 – 1,500,000");
  assert.equal(view.lead.budgetShort, "AED 1.2M – 1.5M");
  assert.deepEqual(view.timeline.map(entry => [entry.title, entry.actor, entry.description, entry.note]), [
    ["Pipeline changed", "Aisha Rahman", "Moved to contacted.", null],
    ["Website enquiry received", "From the website form", null, "Looking for a 2 bed"],
    ["Lead activity", "Company member", null, null],
  ]);
  assert.equal(view.followUps[0]?.assignee, "Aisha Rahman");
  assert.ok(!JSON.stringify(view).includes("private contact note"), "contact notes stay on the server");
  assert.ok(!("stageType" in view.pipelines[0]!.stages[0]!), "only the fields the app uses");
});

test("leads without a budget, assignee or source get nulls, not invented values", () => {
  const bare: LeadRecord = { id: leadId, organizationId: company, fullName: "Walk-in", status: "NEW", createdAt: "2026-12-01T06:00:00.000Z", updatedAt: "2026-12-01T06:00:00.000Z" };
  const view = toMobileLeadDetail({ ...workspace, pipelines: [], lead: bare, activities: [], hasMoreActivities: false, activityPage: 1, followUps: [], followUpPage: 1, hasMoreFollowUps: false, followUpTotal: 0 });
  assert.deepEqual(mobileLeadDetailSchema.parse(view), view);
  assert.equal(view.lead.budget, null);
  assert.equal(view.lead.assignee, null);
  assert.equal(view.lead.stage, "New");
  assert.equal(view.lead.priority, "NORMAL");
  assert.equal(view.enquiry, null);
});

test("stage choices: linked leads move by stage ID, in pipeline order", () => {
  const choice = leadStageChoice(lead, [pipeline]);
  assert.equal(choice.usesStageIds, true);
  assert.deepEqual(choice.options.map(option => option.name), ["New enquiry", "Contacted", "Qualified", "Won", "Lost"]);
  assert.deepEqual(choice.options.filter(option => option.selected).map(option => option.name), ["Contacted"]);
  const qualified = choice.options[2]!;
  assert.deepEqual(leadStageRequest(choice, qualified), { path: "stage", method: "POST", body: { pipelineStageId: qualified.id } });
  assert.equal(canChangeLeadStage(choice), true);
});

test("stage choices: legacy leads without a pipeline use the default one through the status endpoint", () => {
  const legacy = { status: "NEW" as const, pipelineId: null, pipelineStageId: null, archivedAt: null };
  const choice = leadStageChoice(legacy, [pipeline]);
  assert.equal(choice.usesStageIds, false);
  assert.deepEqual(choice.options.filter(option => option.selected).map(option => option.status), ["NEW"]);
  assert.deepEqual(leadStageRequest(choice, choice.options[1]!), { path: "status", method: "PATCH", body: { status: "CONTACTED" } });
});

test("stage choices: with no pipeline, the plain statuses are offered, without Converted unless the lead is converted", () => {
  const plain = leadStageChoice({ status: "NEW", pipelineId: null, pipelineStageId: null, archivedAt: null }, []);
  assert.ok(!plain.options.some(option => option.status === "CONVERTED"));
  const converted = leadStageChoice({ status: "CONVERTED", pipelineId: null, pipelineStageId: null, archivedAt: null }, []);
  assert.deepEqual(converted.options.filter(option => option.selected).map(option => option.status), ["CONVERTED"]);
  assert.equal(converted.closed, true);
});

test("stage choices: closed and archived leads keep their stage", () => {
  assert.equal(canChangeLeadStage(leadStageChoice({ ...lead, status: "WON" }, [pipeline])), false);
  assert.equal(canChangeLeadStage(leadStageChoice({ ...lead, archivedAt: "2026-12-03T00:00:00.000Z" }, [pipeline])), false);
  const converted = leadStageChoice({ ...lead, status: "CONVERTED", pipelineStageId: null }, [pipeline]);
  assert.deepEqual(converted.options.filter(option => option.selected).map(option => option.status), ["WON"], "a converted lead shows as won in the pipeline");
});

test("only members who manage assignments receive the list of agents", () => {
  const base = { lead, activities: [], hasMoreActivities: false, activityPage: 1, followUps: [], followUpPage: 1, hasMoreFollowUps: false, followUpTotal: 0 };
  const agentView = toMobileLeadDetail({ ...workspace, ...base });
  assert.deepEqual(agentView.assignees, []);
  const ownerView = toMobileLeadDetail({ ...workspace, ...base, membership: { id: member, role: "OWNER" }, canManageAssignments: true });
  assert.deepEqual(mobileLeadDetailSchema.parse(ownerView), ownerView);
  assert.deepEqual(ownerView.assignees, [{ id: member, name: "Aisha Rahman" }]);
});

test("assignment rules: managers and up reassign; only owners and admins override a closed lead", async () => {
  const { canOverrideClosedLead, canReassignLead } = await import("../src/modules/leads/assignment");
  assert.equal(canReassignLead({ canManageAssignments: true, archived: false }), true);
  assert.equal(canReassignLead({ canManageAssignments: true, archived: true }), false);
  assert.equal(canReassignLead({ canManageAssignments: false, archived: false }), false);
  assert.deepEqual((["OWNER", "ADMIN", "MANAGER", "AGENT"] as const).map(canOverrideClosedLead), [true, true, false, false]);
});

test("list rows show a compact budget, as the mobile design does", () => {
  const budget = (budgetMin: number | null, budgetMax: number | null) => leadBudgetCompact({ budgetMin, budgetMax, currency: "AED" });
  assert.equal(budget(2250000, 3230000), "AED 2.25M – 3.23M");
  assert.equal(budget(604000, 868000), "AED 604K – 868K");
  assert.equal(budget(null, 5000000), "Up to AED 5M");
  assert.equal(budget(1450000, null), "From AED 1.45M");
  assert.equal(budget(999999, 2500000000), "AED 1M – 2.5B");
  assert.equal(budget(0, 950), "AED 0 – 950");
  assert.equal(budget(null, null), null);
});

test("an app on this version still reads a server without the list budget (fields added 2026-12-15)", () => {
  const { budget, location, ...older } = toMobileLeadList({
    ...workspace, leads: [lead], total: 1, hasNext: false, metrics: { total: 1, new: 0, qualified: 0, won: 0 },
    filters: { page: 1, pageSize: 25 } as LeadListData["filters"],
  }).leads[0]!;
  assert.ok(budget && location);
  const parsed = mobileLeadListSchema.parse({ companyId: company, membershipId: member, role: "AGENT", leads: [older], total: 1, page: 1, hasNext: false, metrics: { total: 1, new: 0, qualified: 0, won: 0 }, stages: [], assignees: [] });
  assert.equal(parsed.leads[0]?.budget, null);
  assert.equal(parsed.leads[0]?.location, null);
});

test("a pipeline column's value sums the top budgets, only when they share one currency", async () => {
  const { pipelineColumnValue } = await import("../src/modules/mobile/leads");
  assert.equal(pipelineColumnValue([{ topBudget: { amount: 1500000, currency: "AED" } }, { topBudget: { amount: 2250000, currency: "AED" } }, { topBudget: null }]), "AED 3.8M");
  assert.equal(pipelineColumnValue([{ topBudget: { amount: 1500000, currency: "AED" } }, { topBudget: { amount: 400000, currency: "USD" } }]), null);
  assert.equal(pipelineColumnValue([{ topBudget: null }]), null);
  assert.equal(pipelineColumnValue([]), null);
});
