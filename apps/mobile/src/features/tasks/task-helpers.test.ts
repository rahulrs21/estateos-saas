import type { MobileTask } from "@estateos/shared/mobile";

import { completeTaskPath } from "@/api/tasks";
import { dueLabel, relativeDue } from "@/lib/dates";

jest.mock("@/auth/session", () => ({}));

const now = new Date("2026-12-09T10:00:00.000Z"); // 2 PM in Dubai
const lead = "33333333-3333-4333-8333-333333333333";
const task = (overrides: Partial<MobileTask>): MobileTask => ({
  kind: "FOLLOW_UP", id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", title: "Call back", dueAt: "2026-12-09T08:00:00.000Z",
  leadId: lead, leadName: "Omar Haddad", listing: null, queue: false, fromWorkflow: false, ...overrides,
});

describe("task helpers", () => {
  it("complete follow-ups through the lead and work tasks through their own endpoint", () => {
    expect(completeTaskPath(task({}))).toBe(`/api/leads/${lead}/follow-ups/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/complete`);
    expect(completeTaskPath(task({ kind: "WORK_TASK", leadId: null }))).toBe("/api/tasks/work/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/complete");
    expect(completeTaskPath(task({ id: "../x" }))).toBeNull();
    expect(completeTaskPath(task({ leadId: null }))).toBeNull();
  });

  it("say when a task is due in Dubai time, and how far off", () => {
    expect(dueLabel("2026-12-09T13:00:00.000Z", now)).toBe("Today, 5:00 PM");
    expect(dueLabel("2026-12-10T06:00:00.000Z", now)).toBe("Tomorrow, 10:00 AM");
    expect(dueLabel("2026-12-15T05:30:00.000Z", now)).toBe("Tue 15 Dec, 9:30 AM");
    expect(relativeDue("2026-12-07T10:00:00.000Z", now)).toBe("2 days overdue");
    expect(relativeDue("2026-12-09T13:00:00.000Z", now)).toBe("in 3 h");
    expect(relativeDue("2026-12-09T10:30:00.000Z", now)).toBe("in 30 min");
  });
});
