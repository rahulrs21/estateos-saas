import type { MobileDashboard } from "@estateos/shared/mobile";
import { render } from "@testing-library/react-native";
import { Platform } from "react-native";

import { emptyWidget, lockedWidget, todayWidget } from "./widget-model";
import { clearWidget, WidgetSync } from "./widget-sync";

const mockUpdate = jest.fn();
let mockCompany = { id: "c1", name: "Demo Realty", role: "AGENT" };
let mockLocked = false;
let mockDashboard: { data?: unknown; dataUpdatedAt: number; isPlaceholderData: boolean };

jest.mock("expo", () => ({ requireOptionalNativeModule: () => ({}) }));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { scheme: "estateos-dev" } } }));
jest.mock("./today-widget", () => ({ __esModule: true, default: { updateSnapshot: (props: unknown) => mockUpdate(props) } }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: mockCompany }) }));
jest.mock("@/features/lock/app-lock", () => ({ useAppLock: () => ({ enabled: mockLocked }) }));
jest.mock("@/lib/crash-reporting", () => ({ reportError: jest.fn() }));
jest.mock("@/api/dashboard", () => ({ useDashboard: () => mockDashboard }));

const LOADED = Date.parse("2026-12-24T05:41:00Z");
const tasks = (data: Partial<{ overdue: number; dueToday: number; dueNext7Days: number; truncated: boolean }> = {}): Pick<MobileDashboard, "tasks"> =>
  ({ tasks: { status: "ok", data: { overdue: 2, dueToday: 3, dueNext7Days: 7, truncated: false, ...data } } });
const loaded = (companyId: string) => ({ data: { companyId, ...tasks() }, dataUpdatedAt: LOADED, isPlaceholderData: false });

describe("Today widget figures", () => {
  it("counts the member's tasks and says when, in Dubai time", () => {
    const props = todayWidget("estateos-dev", "Demo Realty", tasks(), LOADED);
    expect(props).toMatchObject({ title: "Demo Realty", asOf: "24 Dec, 9:41 AM", links: { today: "estateos-dev://", newLead: "estateos-dev://new-lead" } });
    expect(props?.figures).toEqual([
      { label: "Overdue", value: "2", alert: true },
      { label: "Due Today", value: "3", alert: false },
      { label: "Next 7 Days", value: "7", alert: false },
    ]);
  });

  it("shows a minimum when the server stopped counting, and no alert at zero", () => {
    expect(todayWidget("x", "Demo", tasks({ overdue: 50, truncated: true }), LOADED)?.figures[0]?.value).toBe("50+");
    expect(todayWidget("x", "Demo", tasks({ overdue: 0 }), LOADED)?.figures[0]?.alert).toBe(false);
  });

  it("keeps the last figures when the tasks did not load", () => {
    expect(todayWidget("x", "Demo", { tasks: { status: "error", message: "No" } }, LOADED)).toBeNull();
  });

  it("names no company and no figure when signed out or locked", () => {
    for (const props of [emptyWidget("x"), lockedWidget("x")]) expect(props).toMatchObject({ title: "EstateOS", asOf: "", figures: [] });
  });
});

describe("Keeping the widget in step", () => {
  const platform = Platform.OS;
  beforeAll(() => { Platform.OS = "android"; });
  afterAll(() => { Platform.OS = platform; });
  beforeEach(() => {
    jest.clearAllMocks();
    mockCompany = { id: "c1", name: "Demo Realty", role: "AGENT" };
    mockLocked = false;
    mockDashboard = loaded("c1");
  });

  it("shows the active company's figures", async () => {
    await render(<WidgetSync />);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({ title: "Demo Realty" });
  });

  it("clears the last company's figures as soon as the company changes", async () => {
    const { rerender } = await render(<WidgetSync />);
    mockCompany = { id: "c2", name: "ProPixel", role: "OWNER" };
    // Until the new company's dashboard arrives, the old one is still on hand.
    mockDashboard = { ...loaded("c1"), isPlaceholderData: true };
    await rerender(<WidgetSync />);
    expect(mockUpdate).toHaveBeenLastCalledWith(emptyWidget("estateos-dev"));
    mockDashboard = loaded("c2");
    await rerender(<WidgetSync />);
    expect(mockUpdate.mock.lastCall?.[0]).toMatchObject({ title: "ProPixel" });
  });

  it("shows no figures while the app lock is on, and none after signing out", async () => {
    mockLocked = true;
    await render(<WidgetSync />);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith(lockedWidget("estateos-dev"));
    clearWidget();
    expect(mockUpdate).toHaveBeenLastCalledWith(emptyWidget("estateos-dev"));
  });
});
