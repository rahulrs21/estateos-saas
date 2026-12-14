import type { MobileTask, MobileTasks } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { completeTaskPath } from "@/api/tasks";
import TasksScreen from "@/app/(app)/(tabs)/tasks";
import { dueLabel, relativeDue } from "@/lib/dates";

import { TaskRow } from "./task-row";

jest.mock("@/auth/session", () => ({}));

const mockComplete = jest.fn();
const mockNavigate = jest.fn();
let mockTasks: MobileTasks;

jest.mock("expo-router", () => ({
  useIsFocused: () => true, router: { navigate: (...args: unknown[]) => mockNavigate(...args) } }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "ProPixel", role: "MANAGER" } }) }));
jest.mock("@/api/tasks", () => ({
  ...jest.requireActual("@/api/tasks"),
  useTasks: () => ({ data: mockTasks, isPending: false, isError: false, dataUpdatedAt: Date.parse("2026-12-09T10:00:00.000Z"), refetch: jest.fn() }),
  useCompleteTask: () => ({ mutate: mockComplete }),
}));

const now = new Date("2026-12-09T10:00:00.000Z"); // 2 PM in Dubai
const lead = "33333333-3333-4333-8333-333333333333";
const task = (overrides: Partial<MobileTask>): MobileTask => ({
  kind: "FOLLOW_UP", id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", title: "Call back", dueAt: "2026-12-09T08:00:00.000Z",
  leadId: lead, leadName: "Omar Haddad", listing: null, queue: false, fromWorkflow: false, ...overrides,
});
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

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

describe("TaskRow", () => {
  it("completes with the round button and opens the lead from the rest", async () => {
    const onComplete = jest.fn();
    const onOpen = jest.fn();
    const item = task({});
    await render(<TaskRow task={item} due="OVERDUE" now={now} onComplete={onComplete} onOpen={onOpen} />);
    await fireEvent.press(screen.getByRole("button", { name: "Complete: Call back" }));
    expect(onComplete).toHaveBeenCalledWith(item);
    await fireEvent.press(screen.getByRole("button", { name: /Call back, Follow-up, Omar Haddad, Today, 12:00 PM · 2 h overdue/ }));
    expect(onOpen).toHaveBeenCalledWith(item);
  });
});

describe("Tasks", () => {
  beforeEach(() => { mockComplete.mockClear(); mockNavigate.mockClear(); });

  it("groups open tasks by when they are due, with the team queue as a filter", async () => {
    mockTasks = {
      companyId: "c1", role: "MANAGER", truncated: false,
      tasks: [
        task({}),
        task({ kind: "WORK_TASK", id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Photograph the villa", dueAt: "2026-12-09T14:00:00.000Z", leadId: null, leadName: null, listing: "EST-42 · Marina villa", queue: true }),
        task({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", title: "Send brochure", dueAt: "2026-12-12T06:00:00.000Z" }),
      ],
    };
    await render(<SafeAreaProvider initialMetrics={metrics}><TasksScreen /></SafeAreaProvider>);
    expect(screen.getByText("3 open · 1 overdue")).toBeOnTheScreen();
    // The header counts what is due (spoken as one), and the list has a section per group.
    expect(screen.getByLabelText("Overdue, 1")).toBeOnTheScreen();
    expect(screen.getAllByText("Overdue")).toHaveLength(2);
    expect(screen.getByText("Due today")).toBeOnTheScreen();
    expect(screen.getByText("Next 7 days")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Team queue" }));
    expect(screen.queryByText("Call back")).toBeNull();
    expect(screen.getByText("Photograph the villa")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Complete: Photograph the villa" }));
    expect(mockComplete).toHaveBeenCalledWith(expect.objectContaining({ title: "Photograph the villa" }));
  });

  it("says when everything is done", async () => {
    mockTasks = { companyId: "c1", role: "AGENT", truncated: false, tasks: [] };
    await render(<SafeAreaProvider initialMetrics={metrics}><TasksScreen /></SafeAreaProvider>);
    expect(screen.getAllByText("All caught up").length).toBeGreaterThan(0);
    expect(screen.queryByRole("togglebutton", { name: "Team queue" })).toBeNull();
  });
});
