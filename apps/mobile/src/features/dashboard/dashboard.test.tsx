import type { MobileDashboard } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { KpiCard } from "./kpi-card";
import { BarChart, PerformanceCard } from "./performance-card";
import { changeText, rangeText } from "./ranges";
import { SourcesCard, Total } from "./sources-card";

// Skia and the chart draw natively; under Jest they render nothing.
jest.mock("@shopify/react-native-skia", () => {
  const none = () => null;
  return { Canvas: none, Path: none, Circle: none, Group: none, LinearGradient: none, Line: none, vec: (x: number, y: number) => ({ x, y }), Skia: { XYWHRect: () => ({}), PathBuilder: { Make: () => ({ arcToOval: () => ({ build: () => ({}) }) }) } } };
});
jest.mock("victory-native", () => ({
  CartesianChart: () => null,
  Area: () => null,
  Line: () => null,
  useChartPressState: () => ({ state: { isActive: { get: () => false }, matchedIndex: { get: () => -1 }, x: { position: { get: () => 0 } }, y: { count: { position: { get: () => 0 } } } }, isActive: false }),
}));

const dashboard: MobileDashboard = {
  companyId: "c1", range: "30d", from: "2026-11-15", to: "2026-12-14", bucket: "day", label: "Last 30 days", versus: "previous 30 days", scope: "COMPANY",
  leads: { status: "ok", data: {
    total: 67, won: 2, wonPercent: 3, overdueFollowUps: 1,
    change: { leads: { direction: "up", percent: 12 }, won: { direction: "new" } },
    volume: [{ date: "2026-12-12", count: 9 }, { date: "2026-12-13", count: 50 }, { date: "2026-12-14", count: 8 }],
    sources: { total: 67, slices: [{ label: "WhatsApp", count: 40, percent: 60 }, { label: "Meta Lead Ads", count: 20, percent: 30 }, { label: "Other", count: 7, percent: 10 }] },
    stages: [],
  } },
  pipeline: { status: "ok", data: { negotiation: 3, openLeads: 66 } },
  tasks: { status: "ok", data: { overdue: 1, dueToday: 0, dueNext7Days: 0, truncated: false } },
  activity: { status: "ok", data: [] },
};

describe("dashboard cards", () => {
  it("read each figure with its change, and open what they count", async () => {
    const onPress = jest.fn();
    await render(<KpiCard icon="leads" tone="teal" label="New leads" value={67} note={changeText({ direction: "up", percent: 12 }, "previous 30 days")} onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "New leads, 67, ▲ 12% vs previous 30 days" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("say when a figure is loading or unavailable", async () => {
    await render(<><KpiCard icon="tasks" tone="blue" label="Tasks due in 7 days" value={undefined} /><KpiCard icon="money" tone="amber" label="In negotiation" value={null} /></>);
    expect(screen.getByLabelText("Tasks due in 7 days, loading")).toBeOnTheScreen();
    expect(screen.getByLabelText("In negotiation, unavailable")).toBeOnTheScreen();
  });

  it("show lead performance with the web's summary, and switch period", async () => {
    const onRange = jest.fn();
    await render(<PerformanceCard dashboard={dashboard} range="30d" onRange={onRange} loading={false} />);
    expect(screen.getByLabelText("Total new leads, 67")).toBeOnTheScreen();
    expect(screen.getByLabelText("Average per day, 2.2")).toBeOnTheScreen();
    expect(screen.getByLabelText("Best day, 50 on 13 Dec")).toBeOnTheScreen();
    expect(screen.getByText("15 Nov 2026 – 14 Dec 2026", { exact: false })).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Last 30 days" })).toHaveProp("accessibilityState", { selected: true });
    await fireEvent.press(screen.getByRole("tab", { name: "Last 90 days" }));
    expect(onRange).toHaveBeenCalledWith("90d");
  });

  it("break new leads down by channel", async () => {
    await render(<SourcesCard dashboard={dashboard} />);
    expect(screen.getByLabelText("67 new leads: WhatsApp 60%, Meta Lead Ads 30%, Other 10%")).toBeOnTheScreen();
    expect(screen.getByLabelText("WhatsApp, 40 leads, 60%")).toBeOnTheScreen();
  });

  it("fall back to plain bars and the total where the build has no Skia", async () => {
    if (dashboard.leads.status !== "ok") throw new Error("no leads");
    await render(<><BarChart leads={dashboard.leads.data} dimmed={false} /><Total total={67} /></>);
    expect(screen.getByLabelText("Chart of new leads: 67 in 3 points, the most in one point 50.")).toBeOnTheScreen();
    expect(screen.getByLabelText("67 new leads")).toBeOnTheScreen();
  });

  it("word periods and changes as the web does", () => {
    expect(rangeText("2026-12-14", "2026-12-14")).toBe("14 Dec 2026");
    expect(changeText({ direction: "down", percent: 8 }, "previous 7 days")).toEqual({ text: "▼ 8% vs previous 7 days", tone: "down" });
    expect(changeText({ direction: "new" }, "x")).toEqual({ text: "New this period", tone: "up" });
    expect(changeText(null, "x")).toBeNull();
  });
});
