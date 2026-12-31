import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyDue } from "../src/modules/dashboard/dashboard-model";
import { mobileTasksSchema, toMobileTasks } from "../src/modules/mobile/tasks";

const company = "11111111-1111-4111-8111-111111111111";

test("GET /api/mobile/tasks merges follow-ups and work tasks, soonest first, and matches the app's schema", () => {
  const view = toMobileTasks(company, {
    role: "MANAGER",
    followUps: [{ id: "aaaaaaaabbbb4ccc8dddeeeeeeeeeeee", title: "Call back", dueAt: "2026-12-12T08:00:00.000Z", leadId: "33333333333343338333333333333333", lead: { fullName: "Omar Haddad" } }],
    workTasks: [
      { id: "w1", title: "Photograph the villa", dueAt: "2026-12-10T06:00:00.000Z", assignedMembershipId: null, listingId: "l1", listing: { title: "Marina villa", listingReference: "EST-42" }, sourceExecutionId: "x1" },
      { id: "w2", title: "Check documents", dueAt: "2026-12-11T06:00:00.000Z", assignedMembershipId: "m1", leadId: "33333333-3333-4333-8333-333333333333" },
    ],
  });
  assert.deepEqual(mobileTasksSchema.parse(view), view);
  assert.deepEqual(view.tasks.map(task => task.title), ["Photograph the villa", "Check documents", "Call back"]);
  const [queued, mine, followUp] = view.tasks;
  assert.equal(queued?.queue, true, "an unassigned work task is the team queue");
  assert.equal(queued?.fromWorkflow, true);
  assert.equal(queued?.listing, "EST-42 · Marina villa");
  assert.equal(mine?.queue, false);
  assert.equal(followUp?.id, "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
  assert.equal(followUp?.leadId, "33333333-3333-4333-8333-333333333333");
  assert.equal(followUp?.leadName, "Omar Haddad");
  assert.equal(view.truncated, false);
});

test("a deal's task names the deal in text, because installed apps have no deal screen, and still fits their schema", () => {
  const view = toMobileTasks(company, { role: "AGENT", followUps: [], workTasks: [{ id: "w1", title: "Chase the NOC", dueAt: "2026-12-10T06:00:00.000Z", assignedMembershipId: "m1", dealId: "4f2a91c0000040008000000000000001" }] });
  assert.deepEqual(mobileTasksSchema.parse(view), view);
  assert.equal(view.tasks[0]?.listing, "Deal D-4F2A91C0"); assert.equal(view.tasks[0]?.leadId ?? null, null);
});

test("tasks are grouped by Dubai calendar day, as on the web", () => {
  const now = new Date("2026-12-09T10:00:00.000Z"); // 2 PM in Dubai
  assert.equal(classifyDue("2026-12-09T09:00:00.000Z", now), "OVERDUE");
  assert.equal(classifyDue("2026-12-09T19:00:00.000Z", now), "TODAY"); // 11 PM Dubai
  assert.equal(classifyDue("2026-12-09T20:30:00.000Z", now), "THIS_WEEK"); // 12:30 AM the next Dubai day
  assert.equal(classifyDue("2026-12-30T06:00:00.000Z", now), "LATER");
});
