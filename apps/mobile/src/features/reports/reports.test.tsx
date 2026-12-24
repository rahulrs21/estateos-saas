import type { MobileCallReport, MobileCampaign, MobileCampaignList, MobileLeadReport } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import CampaignScreen from "@/app/(app)/campaign";
import MarketingScreen from "@/app/(app)/marketing";
import ReportsScreen from "@/app/(app)/reports";

import { lengthText, outcomeLine, periodText, volumeLabels } from "./report-model";

const mockPush = jest.fn();
let mockRole = "OWNER";
let mockAsked: Record<string, unknown[][]> = {};
let mockAnswers: Record<string, unknown> = {};
const mockAsk = (name: string, ...args: unknown[]) => { (mockAsked[name] ??= []).push(args); return mockAnswers[name]; };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useLocalSearchParams: () => ({ key: "marina launch", name: "Marina Launch", period: "90d" }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: mockRole } }) }));
jest.mock("@/api/reports", () => ({
  useLeadReport: (_company: string, ...args: unknown[]) => mockAsk("leads", ...args),
  useCallReport: (_company: string, ...args: unknown[]) => mockAsk("calls", ...args),
  useCampaigns: (_company: string, ...args: unknown[]) => mockAsk("campaigns", ...args),
  useCampaign: (_company: string, ...args: unknown[]) => mockAsk("campaign", ...args),
}));
// The choices as plain buttons: the native sheet is covered by its own tests.
jest.mock("@/components/ui/action-sheet", () => {
  const { useState } = jest.requireActual("react");
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    useActionSheet: () => {
      const [open, setOpen] = useState(null);
      return {
        show: setOpen,
        sheet: open ? open.actions.map((action: { label: string; onPress: () => void }) => (
          <Pressable key={action.label} accessibilityRole="menuitem" accessibilityLabel={action.label} onPress={() => { setOpen(null); action.onPress(); }}><Text>{action.label}</Text></Pressable>
        )) : null,
      };
    },
  };
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (element: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
const loaded = (data: unknown) => ({ data, isError: false, error: null, refetch: jest.fn() });
const failed = (error: unknown) => ({ data: undefined, isError: true, error, refetch: jest.fn() });
const last = (name: string) => mockAsked[name]?.at(-1);

const leadReport: MobileLeadReport = {
  companyId: "c1", from: "2026-11-25", to: "2026-12-24", bucket: "day", scope: "COMPANY",
  summary: { total: 1240, won: 62, wonPercent: 5, unassigned: 4, overdueFollowUps: 9 },
  volume: [{ date: "2026-11-25", count: 0 }, { date: "2026-12-03", count: 7 }, { date: "2026-12-24", count: 2 }],
  channels: [{ key: "META_LEAD_AD", label: "Meta lead ad", leads: 12, qualified: 5, won: 1 }],
  campaigns: [{ key: "marina launch", label: "Marina Launch", channel: "Meta lead ad", spend: "AED 5,000", costPerLead: "AED 416.67", leads: 12, qualified: 5, won: 1 }],
  sources: [], stages: Array.from({ length: 9 }, (_, index) => ({ label: `Stage ${index + 1}`, count: 9 - index })), agents: [{ label: "Sara", count: 1 }],
  options: { sources: [], stages: [], agents: [{ id: "m1", label: "Sara" }, { id: "m2", label: "Omar" }] },
};
const meetings = { scheduled: 2, held: 3, noShow: 0, cancelled: 1 };
const callReport: MobileCallReport = {
  from: "2026-11-25", to: "2026-12-24", companyWide: false, truncated: false, manualCalls: 4,
  totals: { attempts: 10, answered: 6, incoming: 0, missed: 0, conversations: 5, averageAnsweredSeconds: 125, inProgress: 0 },
  outcomes: [{ outcome: "INTERESTED", count: 2 }, { outcome: "WRONG_NUMBER", count: 0 }], meetings, agents: [],
  byAgent: [{ agentId: "m1", agentName: "Sara", attempts: 10, answered: 6, incoming: 0, missed: 0, conversations: 5, averageAnsweredSeconds: 125, answerRate: 60, interested: 2, viewingRequested: 1, meetings }],
};
const figures = { leads: 12, qualified: 5, won: 1, spend: "AED 5,000", costPerLead: "AED 416.67", costPerQualified: "AED 1,000", costPerWon: "AED 5,000" };
const row = { key: "marina launch", name: "Marina Launch", platform: "Meta", channel: "Meta lead ad", status: "Paused", ...figures };
const campaigns: MobileCampaignList = { companyId: "c1", from: "2026-11-25", to: "2026-12-24", totals: figures, campaigns: [row] };
const campaign: MobileCampaign = {
  companyId: "c1", from: "2026-09-26", to: "2026-12-24", campaign: row,
  details: { startsOn: "2026-12-01", endsOn: null, budget: "AED 20,000", owner: "Sara", notes: "Sea view units" },
  entries: Array.from({ length: 8 }, (_, index) => ({ id: `e${index}`, from: `2026-12-0${index + 1}`, to: `2026-12-0${index + 1}`, amount: `AED ${index + 1}00`, source: "By hand", note: null })),
  channels: [{ label: "Meta lead ad", count: 30 }],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "OWNER"; mockAsked = {};
  mockAnswers = { leads: loaded(leadReport), calls: loaded(callReport), campaigns: loaded(campaigns), campaign: loaded(campaign) };
});

describe("Reports", () => {
  it("shows the lead report with whose figures they are, and asks for the calls report only when opened", async () => {
    await show(<ReportsScreen />);
    expect(screen.getByText("25 Nov – 24 Dec 2026 · Whole company")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total Leads, 1,240")).toBeOnTheScreen();
    expect(screen.getByLabelText("Meta lead ad, 12 leads, 5 qualified (41.7%) · 1 won (8.3%)")).toBeOnTheScreen();
    expect(screen.getByLabelText(/AED 5,000 spent · AED 416.67 per lead/)).toBeOnTheScreen();
    expect(last("calls")?.[1]).toBe(false);
    await fireEvent.press(screen.getByRole("tab", { name: "Calls and Meetings" }));
    expect(last("calls")?.[1]).toBe(true);
    expect(last("leads")?.[1]).toBe(false);
  });

  it("filters by period and agent, and can go back to all agents", async () => {
    await show(<ReportsScreen />);
    await fireEvent.press(screen.getByRole("button", { name: /^Agent/ }));
    await fireEvent.press(screen.getByRole("menuitem", { name: "Omar" }));
    await fireEvent.press(screen.getByRole("button", { name: /^Period/ }));
    await fireEvent.press(screen.getByRole("menuitem", { name: "Last 12 months" }));
    expect(last("leads")?.[0]).toEqual({ period: "1y", agent: "m2", source: null, stage: null });
    expect(screen.getByText(/ · Omar$/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /^Agent/ }));
    await fireEvent.press(screen.getByRole("menuitem", { name: "All agents" }));
    expect(last("leads")?.[0]).toMatchObject({ agent: null });
  });

  it("offers no agent filter to a member who only sees their own, and no year for calls", async () => {
    mockAnswers.leads = loaded({ ...leadReport, scope: "ASSIGNED_TO_YOU", options: { ...leadReport.options, agents: [{ id: "m1", label: "Sara" }] } });
    await show(<ReportsScreen />);
    expect(screen.getByText(/Leads assigned to you/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Agent/ })).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Calls and Meetings" }));
    expect(screen.getByText(/Your calls and meetings/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Agent/ })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Period/ }));
    expect(screen.queryByRole("menuitem", { name: "Last 12 months" })).toBeNull();
  });

  it("keeps attempts, conversations and meetings apart, and leaves out outcomes nobody recorded", async () => {
    await show(<ReportsScreen />);
    await fireEvent.press(screen.getByRole("tab", { name: "Calls and Meetings" }));
    expect(screen.getByLabelText("Outgoing Attempts, 10, 6 answered (60%)")).toBeOnTheScreen();
    expect(screen.getByLabelText("Average Call, 2m 05s, Answered calls")).toBeOnTheScreen();
    expect(screen.getByLabelText("Held, 3")).toBeOnTheScreen();
    expect(screen.getByLabelText("Sara, 10 calls, 6 of 10 attempts answered · 5 conversations · 2 interested · 1 viewing request · 3 meetings held")).toBeOnTheScreen();
    expect(screen.queryByText(/Wrong number/i)).toBeNull();
  });

  it("opens the rest of a long list on request", async () => {
    await show(<ReportsScreen />);
    expect(screen.queryByText("Stage 9")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show All 9" }));
    expect(screen.getByText("Stage 9")).toBeOnTheScreen();
  });

  it("says why a report did not load, and tries again", async () => {
    const answer = failed(new ApiError(403, "FORBIDDEN", "You can only report on leads assigned to you."));
    mockAnswers.leads = answer;
    await show(<ReportsScreen />);
    expect(screen.getByText("You can only report on leads assigned to you.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /^Try Again/ }));
    expect(answer.refetch).toHaveBeenCalled();
  });
});

describe("Marketing", () => {
  it("lists campaigns with what they cost, and opens one with the same period", async () => {
    await show(<MarketingScreen />);
    expect(screen.getByText("1 campaign · 25 Nov – 24 Dec 2026")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /^Marina Launch, Paused, Meta · Meta lead ad, 12 leads.*AED 5,000 spent · AED 416.67 per lead$/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/campaign", params: { key: "marina launch", name: "Marina Launch", period: "30d" } });
  });

  it("asks the server for nothing for an agent", async () => {
    mockRole = "AGENT";
    mockAnswers.campaigns = loaded(undefined); mockAnswers.campaign = loaded(undefined);
    await show(<MarketingScreen />);
    expect(screen.getByText("Not Available")).toBeOnTheScreen();
    expect(last("campaigns")?.[1]).toBe(false);
    await show(<CampaignScreen />);
    expect(last("campaign")?.[2]).toBe(false);
  });

  it("tells an empty filter from having no campaigns", async () => {
    mockAnswers.campaigns = loaded({ ...campaigns, campaigns: [] });
    await show(<MarketingScreen />);
    expect(screen.getByText("No Campaigns")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /^Status/ }));
    await fireEvent.press(screen.getByRole("menuitem", { name: "Ended" }));
    expect(last("campaigns")?.[0]).toMatchObject({ status: "ENDED" });
    expect(screen.getByText("No Results")).toBeOnTheScreen();
  });

  it("shows a campaign's spend and details, in the period it was opened with, and nothing to change", async () => {
    await show(<CampaignScreen />);
    expect(last("campaign")).toEqual(["marina launch", "90d", true]);
    expect(screen.getByLabelText("Planned budget, AED 20,000")).toBeOnTheScreen();
    expect(screen.queryByText("AED 800")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show All 8" }));
    expect(screen.getByText("AED 800")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /Add|Edit|Delete/ })).toBeNull();
  });
});

describe("the wording", () => {
  it("names periods, lengths and shares", () => {
    expect(periodText("2025-12-25", "2026-12-24")).toBe("25 Dec 2025 – 24 Dec 2026");
    expect(periodText("2026-12-24", "2026-12-24")).toBe("24 Dec 2026");
    expect([lengthText(null), lengthText(42), lengthText(125)]).toEqual(["–", "42s", "2m 05s"]);
    expect(outcomeLine({ leads: 0, qualified: 0, won: 0 })).toBe("0 qualified · 0 won");
    expect(volumeLabels({ bucket: "month", volume: [{ date: "2026-11-01", count: 1 }, { date: "2026-12-01", count: 3 }] })).toEqual(["Nov", "Best month: Dec, 3 leads", "Dec"]);
    expect(volumeLabels({ bucket: "day", volume: [{ date: "2026-12-24", count: 0 }] })).toEqual(["24 Dec", "No leads", ""]);
  });
});
