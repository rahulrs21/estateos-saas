import type { MobileDashboard, MobileTask, QuietLead } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import TodayScreen from "@/app/(app)/(tabs)/(today)/index";
import { demoInventoryItems, demoToday } from "@/mocks";

import { barAt } from "./leads-chart";
import { changeLine, dueFigures, newLeadsWidget, outcomeCaptions, percentText, periodDays, shortDay, stageRows, todayEyebrow, upNextRows } from "./today-model";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
let mockDashboard: { data?: MobileDashboard; isError: boolean; error: unknown; refetch: jest.Mock };
let mockTasks: { data?: { tasks: MobileTask[] }; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ useFocusEffect: () => undefined, router: { push: (...args: unknown[]) => mockPush(...args), navigate: (...args: unknown[]) => mockNavigate(...args) } }));
jest.mock("@/lib/app-config", () => ({ appConfig: () => ({ variant: "staging", apiUrl: "https://example.test", androidMaps: false }) }));
jest.mock("@/features/company/active-company", () => ({
  useActiveCompany: () => ({
    company: { id: "c1", name: "Demo Realty", role: "OWNER" },
    me: { user: { uid: "u1", email: "rahul@example.test", displayName: "Rahul DXB" }, companies: [], activeCompany: null, hasPendingInvitations: false },
  }),
}));
jest.mock("@/api/tasks", () => ({ useTasks: () => mockTasks }));
let mockQuiet: QuietLead[] = [];
const mockQuietAsked: boolean[] = [];
jest.mock("@/api/leads", () => ({
  ...jest.requireActual("@/api/leads"),
  useQuietLeads: (_companyId: string, enabled: boolean) => { mockQuietAsked.push(enabled); return { data: enabled ? { companyId: "c1", leads: mockQuiet } : undefined, refetch: jest.fn() }; },
}));
const mockRanges: string[] = [];
let mockListings: { data?: { pages: { items: typeof demoInventoryItems }[] }; refetch: jest.Mock } = { refetch: jest.fn() };
jest.mock("@/api/dashboard", () => ({ useDashboard: (_companyId: string, range: string) => { mockRanges.push(range); return mockDashboard; } }));
jest.mock("@/api/inventory", () => ({ ...jest.requireActual("@/api/inventory"), useInventory: () => mockListings }));
jest.mock("@/api/inbox", () => ({ useFileSource: () => ({ data: undefined }) }));

/** 16 Nov to 15 Dec 2026 with the design's counts. */
const volume = demoToday.newLeads.daily.map((count, index) => {
  const date = new Date(Date.UTC(2026, 10, 16 + index));
  return { date: date.toISOString().slice(0, 10), count };
});

const dashboard: MobileDashboard = {
  companyId: "c1", range: "30d", from: "2026-11-16", to: "2026-12-15", bucket: "day", label: "Last 30 days", versus: "previous 30 days", scope: "COMPANY",
  leads: { status: "ok", data: { total: 67, won: 2, wonPercent: 2.98, overdueFollowUps: 1, change: null, volume, sources: { total: 67, slices: [] }, stages: [] } },
  pipeline: { status: "ok", data: { negotiation: 3, openLeads: 40 } },
  tasks: { status: "ok", data: { overdue: 1, dueToday: 0, dueNext7Days: 1, truncated: false } },
  activity: { status: "ok", data: [] },
};

const now = new Date("2026-12-15T06:00:00.000Z"); // 10 AM on Tuesday 15 December in Dubai
const lead = "33333333-3333-4333-8333-333333333333";
const task = (overrides: Partial<MobileTask>): MobileTask => ({
  kind: "FOLLOW_UP", id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", title: "Share new listings", dueAt: "2026-11-29T13:30:00.000Z",
  leadId: lead, leadName: "Lukas Brandt", listing: null, queue: false, fromWorkflow: false, ...overrides,
});

describe("Today model", () => {
  it("says the Dubai date as the design does", () => {
    expect(todayEyebrow(now)).toBe("TUESDAY, 15 DECEMBER");
    // 11 PM UTC on the 14th is already the 15th in Dubai.
    expect(todayEyebrow(new Date("2026-12-14T23:00:00.000Z"))).toBe("TUESDAY, 15 DECEMBER");
  });

  it("builds the New Leads widget from the 30-day series", () => {
    expect(newLeadsWidget({ total: 67, volume })).toEqual({
      total: 67, perDay: "2.2 per day", daily: demoToday.newLeads.daily, labels: ["16 Nov", "Best day: 17 Nov, 50 leads", "15 Dec"],
    });
    expect(newLeadsWidget({ total: 0, volume: volume.map(point => ({ ...point, count: 0 })) }).labels[1]).toBe("No leads yet");
    expect(newLeadsWidget({ total: 1, volume: [{ date: "2026-12-15", count: 1 }] }).labels[1]).toBe("Best day: 15 Dec, 1 lead");
  });

  it("counts the average over the whole period when the bars are weeks or months", () => {
    const weeks = [{ date: "2026-10-05", count: 20 }, { date: "2026-10-12", count: 70 }];
    expect(newLeadsWidget({ total: 90, volume: weeks }, "week", periodDays("2026-10-01", "2026-12-29"))).toMatchObject({ perDay: "1 per day", labels: ["5 Oct", "Best week: 12 Oct, 70 leads", "12 Oct"] });
    expect(newLeadsWidget({ total: 12, volume: [{ date: "2026-11-01", count: 12 }] }, "month", 365).labels[1]).toBe("Best month: Nov 2026, 12 leads");
    expect(periodDays("2026-12-15", "2026-12-15")).toBe(1);
  });

  it("compares with the period before, in words as well as by an arrow", () => {
    expect(changeLine({ direction: "up", percent: 12.34 }, "previous 30 days")).toEqual({ text: "12.3% vs previous 30 days", direction: "up" });
    expect(changeLine({ direction: "down", percent: -8 }, "yesterday")).toEqual({ text: "8% vs yesterday", direction: "down" });
    expect(changeLine({ direction: "flat", percent: 0 }, "yesterday")).toEqual({ text: "No change vs yesterday", direction: "flat" });
    expect(changeLine({ direction: "new" }, "yesterday")).toEqual({ text: "New vs yesterday", direction: "up" });
    expect(changeLine(null, "yesterday")).toBeNull();
  });

  it("says what is due, and what waits from before", () => {
    expect(dueFigures({ overdue: 4, dueToday: 1, dueNext7Days: 9, truncated: false })).toEqual({ value: "1", caption: "4 overdue", overdue: true });
    expect(dueFigures({ overdue: 0, dueToday: 0, dueNext7Days: 9, truncated: true })).toEqual({ value: "0+", caption: "9+ in 7 days", overdue: false });
    expect(dueFigures({ overdue: 0, dueToday: 0, dueNext7Days: 0, truncated: false }).caption).toBe("nothing waiting");
  });

  it("shows only stages that hold leads, measured against the fullest", () => {
    expect(stageRows([{ label: "New", count: 10 }, { label: "Contacted", count: 0 }, { label: "Won", count: 5 }])).toEqual([{ label: "New", count: 10, share: 1 }, { label: "Won", count: 5, share: 0.5 }]);
    expect(stageRows([])).toEqual([]);
  });

  it("finds the bar under a finger, also past the chart's ends", () => {
    expect([barAt(0, 300, 30), barAt(155, 300, 30), barAt(299, 300, 30), barAt(-20, 300, 30), barAt(400, 300, 30), barAt(10, 0, 30)]).toEqual([0, 15, 29, 0, 29, -1]);
  });

  it("words the outcomes like the design", () => {
    expect(outcomeCaptions({ total: 67, wonPercent: 2.98 }, 3)).toEqual({ won: "3% win rate", negotiating: "4.5% of leads" });
    expect(outcomeCaptions({ total: 0, wonPercent: 0 }, 0)).toEqual({ won: "0% win rate", negotiating: "0% of leads" });
    expect(percentText(Number.NaN)).toBe("0");
    expect(shortDay("2026-01-05")).toBe("5 Jan");
  });

  it("lists the soonest tasks: overdue in red, upcoming follow-ups with a calendar, never the team queue", () => {
    const rows = upNextRows([
      task({}),
      task({ id: "q", kind: "WORK_TASK", title: "Unassigned", leadId: null, leadName: null, queue: true, dueAt: "2026-12-01T06:00:00.000Z" }),
      task({ id: "b", title: "Book a second viewing", leadName: "Huda Al Kaabi", dueAt: "2026-12-15T13:00:00.000Z" }),
      task({ id: "c", kind: "WORK_TASK", title: "Check photos", leadId: null, leadName: null, listing: "DEMO-L-007 · Lakeside", dueAt: "2026-12-16T06:00:00.000Z" }),
    ], now);
    expect(rows.map(row => [row.title, row.subtitle, row.tile, row.overdue])).toEqual([
      ["Share new listings", "Lukas Brandt · 15 days overdue", "red", true],
      ["Book a second viewing", "Huda Al Kaabi · Today, 5:00 PM", "purple", false],
      ["Check photos", "DEMO-L-007 · Lakeside · Tomorrow, 10:00 AM", "blue", false],
    ]);
    expect(rows[0]?.href).toEqual({ pathname: "/lead/[leadId]", params: { leadId: lead } });
    expect(rows[2]?.href).toBe("/agenda");
  });
});

describe("Today screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderToday = () => render(<SafeAreaProvider initialMetrics={metrics}><TodayScreen /></SafeAreaProvider>);

  it("opens the search across leads, contacts and properties", async () => {
    await renderToday();
    await fireEvent.press(screen.getByRole("button", { name: "Search leads, contacts and properties" }));
    expect(mockPush).toHaveBeenLastCalledWith("/search");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockRanges.length = 0;
    mockQuietAsked.length = 0;
    mockQuiet = [];
    jest.useFakeTimers({ now });
    mockDashboard = { data: dashboard, isError: false, error: null, refetch: jest.fn() };
    mockTasks = { data: { tasks: [task({})] }, isPending: false, isError: false, error: null, refetch: jest.fn() };
    mockListings = { data: { pages: [{ items: demoInventoryItems }] }, refetch: jest.fn() };
  });
  afterEach(() => { jest.useRealTimers(); });

  it("greets the member and shows the server's figures in the hero and the overview", async () => {
    await renderToday();
    expect(screen.getByText("Good morning,")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Rahul DXB" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "New leads, Last 30 days, 67, 2.2 per day" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Won, 2, 3% win rate" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Negotiating, 3, 4.5% of leads" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "All leads, 40, all time" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Due today, 0, 1 overdue" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Best day: 17 Nov, 50 leads")).toBeOnTheScreen();
    expect(screen.getByText("Lukas Brandt · 15 days overdue")).toBeOnTheScreen();
    expect(screen.queryByText("Component gallery")).toBeNull();
  });

  it("opens Account, notifications, New Lead, the quick-access screens, a listing and Ask AI", async () => {
    await renderToday();
    await fireEvent.press(screen.getByRole("button", { name: "Account, Rahul DXB" }));
    expect(mockPush).toHaveBeenLastCalledWith("/account");
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    expect(mockPush).toHaveBeenLastCalledWith("/notifications");
    await fireEvent.press(screen.getAllByRole("button", { name: "New lead" })[0]!);
    expect(mockPush).toHaveBeenLastCalledWith("/new-lead");
    await fireEvent.press(screen.getByRole("button", { name: "Agenda" }));
    expect(mockPush).toHaveBeenLastCalledWith("/agenda");
    await fireEvent.press(screen.getByRole("button", { name: "Marisol Yas Gardens, AED 2,810,000, Yas Island" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: "demo-p-023" } });
    await fireEvent.press(screen.getByRole("button", { name: "Ask EstateOS AI, answers from your CRM" }));
    expect(mockNavigate).toHaveBeenLastCalledWith("/ask-ai");
  });

  it("offers leads gone quiet only when nothing is due", async () => {
    mockQuiet = [{ id: lead, name: "Omar Haddad", status: "QUALIFIED", stage: "Qualified", assignee: "Rahul DXB", quietDays: 23 }];
    const { unmount } = await renderToday();
    expect(mockQuietAsked).not.toContain(true);
    expect(screen.queryByText("Omar Haddad")).toBeNull();
    await unmount();

    // The team queue is not the member's own work, so it does not count as due.
    mockTasks = { ...mockTasks, data: { tasks: [task({ queue: true })] } };
    const second = await renderToday();
    expect(screen.getByText("Nothing is due. These leads have gone quiet.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Omar Haddad, Qualified · quiet for 23 days · Rahul DXB" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead/[leadId]", params: { leadId: lead } });
    await second.unmount();

    mockQuiet = [];
    await renderToday();
    await fireEvent.press(screen.getByRole("button", { name: /^All caught up/ }));
    expect(mockPush).toHaveBeenLastCalledWith("/leads");
  });

  it("changes the period of every figure with one tap", async () => {
    await renderToday();
    expect(mockRanges.at(-1)).toBe("30d");
    expect(screen.getAllByRole("radio").map(radio => radio.props.accessibilityLabel)).toEqual(["Today", "Last 7 days", "Last 30 days", "Last 90 days", "Last 12 months"]);
    expect(screen.getByRole("radio", { name: "Last 30 days" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Last 90 days" }));
    expect(mockRanges.at(-1)).toBe("90d");
    expect(screen.getByRole("radio", { name: "Last 90 days" })).toBeChecked();
  });

  it("shows where the leads stand, and how they compare with the period before", async () => {
    if (dashboard.leads.status !== "ok") throw new Error("no figures");
    mockDashboard = { ...mockDashboard, data: { ...dashboard, leads: { status: "ok", data: { ...dashboard.leads.data, change: { leads: { direction: "down", percent: -12 }, won: null }, stages: [{ label: "New", count: 40 }, { label: "Qualified", count: 1 }] } } } };
    await renderToday();
    expect(screen.getByRole("button", { name: "New leads, Last 30 days, 67, 2.2 per day, down 12% vs previous 30 days" })).toBeOnTheScreen();
    expect(screen.getByLabelText("New, 40 leads")).toBeOnTheScreen();
    expect(screen.getByLabelText("Qualified, 1 lead")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "See all leads by stage in Pipeline" }));
    expect(mockPush).toHaveBeenLastCalledWith("/pipeline");
  });

  it("does not call the figures live without internet, and says they are the last ones", async () => {
    const online = await renderToday();
    expect(screen.getByText("LIVE")).toBeOnTheScreen();
    await online.unmount();
    mockDashboard = { ...mockDashboard, fetchStatus: "paused" } as typeof mockDashboard;
    await renderToday();
    expect(screen.queryByText("LIVE")).toBeNull();
    expect(screen.getByText("No internet. This is what loaded last.")).toBeOnTheScreen();
  });

  it("keeps the cards' shape while loading, offers a retry when the figures fail, and hides listings without any", async () => {
    mockDashboard = { data: undefined, isError: true, error: new Error("offline"), refetch: jest.fn() };
    mockTasks = { data: undefined, isPending: true, isError: false, error: null, refetch: jest.fn() };
    mockListings = { data: undefined, refetch: jest.fn() };
    await renderToday();
    expect(screen.getByRole("button", { name: "New leads, Last 30 days, loading" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Loading tasks")).toBeOnTheScreen();
    expect(screen.queryByText("Available listings")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockDashboard.refetch).toHaveBeenCalled();
  });
});
