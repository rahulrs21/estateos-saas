import type { MobileLeadList, MobileLeadSummary } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { LeadListFilters } from "@/api/leads";
import LeadsScreen from "@/app/(app)/(tabs)/leads/index";

import { leadCardNote } from "./lead-card";
import { leadFilters, leadListItems, leadSubtitle, monthTitle, quickFilterFrom, segmentLabels } from "./leads-model";

const mockPush = jest.fn();
const mockSetParams = jest.fn();
let mockParams: { filter?: string } = {};
let mockFilters: LeadListFilters[] = [];
let mockList: { data?: { pages: MobileLeadList[] }; isPending: boolean; isError: boolean; error: unknown; dataUpdatedAt: number } & Record<string, unknown>;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), setParams: (...args: unknown[]) => mockSetParams(...args) },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/api/leads", () => ({
  useLeadList: (_companyId: string, filters: LeadListFilters) => { mockFilters.push(filters); return mockList; },
}));
// FlashList measures on device; under Jest a FlatList renders the same rows.
jest.mock("@shopify/flash-list", () => {
  const { FlatList } = jest.requireActual("react-native");
  return { FlashList: FlatList };
});

const now = new Date("2026-12-15T06:00:00.000Z");
const lead = (overrides: Partial<MobileLeadSummary>): MobileLeadSummary => ({
  id: "l1", name: "Huda Al Kaabi", phone: "+447700900047", email: null, status: "VIEWING_COMPLETED", stage: "Viewed", priority: "URGENT",
  assignee: null, interest: "Townhouse · Yas Island", budget: "AED 2.25M – 3.23M", location: "Yas Island", channel: null, campaign: null,
  followUpAt: null, createdAt: "2026-11-17T08:00:00.000Z", archived: false, contactId: null, topBudget: null, ...overrides,
});
const rahul = lead({ id: "l0", name: "Rahul", status: "NEW", stage: "New", priority: "NORMAL", budget: "Up to AED 5M", location: null, channel: "META_LEAD_AD", createdAt: "2026-12-09T08:00:00.000Z" });
const faisal = lead({ id: "l2", name: "Faisal Al Otaibi", status: "CONTACTED", stage: "Contacted", priority: "NORMAL", budget: "AED 1.45M – 2.09M", location: null, createdAt: "2026-11-10T08:00:00.000Z" });

const page = (leads: MobileLeadSummary[]): MobileLeadList => ({
  companyId: "c1", membershipId: "m1", role: "OWNER", leads, total: 67, page: 1, hasNext: false,
  metrics: { total: 67, new: 30, qualified: 9, won: 2 }, stages: [], assignees: [],
});

describe("Leads model", () => {
  it("labels the segments with their counts", () => {
    expect(segmentLabels({ total: 67, new: 30, qualified: 9, won: 2 })).toEqual(["All 67", "New 30", "Qualified 9", "Won 2"]);
    expect(segmentLabels(undefined)).toEqual(["All", "New", "Qualified", "Won"]);
  });

  it("writes the row subtitle as the design does: budget, then where, else the channel", () => {
    expect(leadSubtitle(lead({}))).toBe("AED 2.25M – 3.23M · Yas Island");
    expect(leadSubtitle(rahul)).toBe("Up to AED 5M · Meta lead ad");
    expect(leadSubtitle(faisal)).toBe("AED 1.45M – 2.09M");
    expect(leadSubtitle(lead({ budget: null, location: null, interest: null }))).toBe("+447700900047");
  });

  it("groups rows by the Dubai month they came in, with the year when it is not this one", () => {
    expect(monthTitle("2026-11-30T21:00:00.000Z", now)).toBe("DECEMBER");
    expect(monthTitle("2025-11-10T08:00:00.000Z", now)).toBe("NOVEMBER 2025");
    const items = leadListItems([rahul, lead({}), faisal], now);
    expect(items.map(item => (item.type === "header" ? item.title : `${item.lead.name}${item.first ? " first" : ""}${item.last ? " last" : ""}`))).toEqual([
      "DECEMBER", "Rahul first last", "NOVEMBER", "Huda Al Kaabi first", "Faisal Al Otaibi last",
    ]);
  });

  it("turns a link or menu choice into the list request", () => {
    expect(quickFilterFrom("overdue")).toBe("overdue");
    expect(quickFilterFrom("anything")).toBeNull();
    expect(leadFilters({ status: "WON", quick: "mine", search: "huda", membershipId: "m1" })).toEqual({ search: "huda", status: "WON", assignedTo: "m1", overdue: false, createdToday: false });
    expect(leadFilters({ status: "", quick: "today", search: "", membershipId: null })).toEqual({ search: "", status: "", assignedTo: null, overdue: false, createdToday: true });
  });
});

describe("Lead card", () => {
  it("names a follow-up that needs attention, else who has the lead", () => {
    expect(leadCardNote(lead({ followUpAt: "2026-12-14T06:00:00.000Z" }), now)).toEqual({ text: "Follow-up overdue", tone: "overdue" });
    expect(leadCardNote(lead({ followUpAt: "2026-12-15T12:00:00.000Z" }), now)).toEqual({ text: "Follow-up today", tone: "today" });
    expect(leadCardNote(lead({ assignee: { id: "m1", name: "Aisha Rahman" } }), now)).toEqual({ text: "Aisha Rahman", tone: "plain" });
    expect(leadCardNote(lead({ followUpAt: "2026-12-14T06:00:00.000Z", archived: true }), now).tone).toBe("plain");
  });
});

describe("Leads screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderLeads = () => render(<SafeAreaProvider initialMetrics={metrics}><LeadsScreen /></SafeAreaProvider>);
  const base = { isPending: false, isError: false, error: null, dataUpdatedAt: now.getTime(), hasNextPage: false, isFetchingNextPage: false, isFetchNextPageError: false, refetch: jest.fn(), fetchNextPage: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockFilters = [];
    mockList = { ...base, data: { pages: [page([rahul, lead({}), faisal])] } };
  });

  it("lists leads by month with their stage, and opens a lead", async () => {
    await renderLeads();
    expect(screen.getByRole("header", { name: "DECEMBER" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "NOVEMBER" })).toBeOnTheScreen();
    expect(screen.getByText("67 leads · 30 new")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Huda Al Kaabi, urgent, AED 2.25M – 3.23M · Yas Island, Viewed, Unassigned" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: "l1", from: "card" } });
  });

  it("filters by stage from the pills, with their counts", async () => {
    await renderLeads();
    expect(mockFilters.at(-1)?.status).toBe("");
    expect(screen.getByRole("tab", { name: "All, 67" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Won, 2" }));
    expect(mockFilters.at(-1)?.status).toBe("WON");
  });

  it("picks a quick filter from the filter button's sheet", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await renderLeads();
    await fireEvent.press(screen.getByRole("button", { name: "Filter" }));
    expect(sheet.mock.calls[0]?.[0].options).toEqual(["All Leads", "Assigned to Me", "Follow-up Overdue", "Created Today", "Cancel"]);
    await act(async () => { sheet.mock.calls[0]?.[1](2); });
    expect(mockSetParams).toHaveBeenCalledWith({ filter: "overdue" });
  });

  it("applies a link's filter, waiting for the member's ID before showing only theirs", async () => {
    mockParams = { filter: "mine" };
    mockList = { ...base, data: undefined, isPending: true };
    const { rerender } = await renderLeads();
    expect(screen.getByLabelText("Loading leads")).toBeOnTheScreen();
    mockList = { ...base, data: { pages: [page([rahul])] } };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><LeadsScreen /></SafeAreaProvider>);
    expect(mockFilters.at(-1)?.assignedTo).toBe("m1");
    expect(screen.getByText("Showing: Assigned to Me")).toBeOnTheScreen();
  });

  it("says there is no internet instead of passing the last results off as a new search's", async () => {
    mockList = { ...mockList, fetchStatus: "paused", isPlaceholderData: true };
    const waiting = await renderLeads();
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    expect(screen.queryByText("Huda Al Kaabi")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
    await waiting.unmount();
    // The right results that could not be refreshed stay, with a note.
    mockList = { ...mockList, isPlaceholderData: false };
    await renderLeads();
    expect(screen.getByText("Huda Al Kaabi")).toBeOnTheScreen();
    expect(screen.getByText("No internet. This is what loaded last.")).toBeOnTheScreen();
  });

  it("says when nothing matches, and offers a retry when the list fails", async () => {
    mockList = { ...base, data: { pages: [page([])] } };
    const { rerender } = await renderLeads();
    expect(screen.getByText("No Leads Yet")).toBeOnTheScreen();
    mockList = { ...base, data: undefined, isError: true, error: new Error("offline") };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><LeadsScreen /></SafeAreaProvider>);
    expect(screen.getByText("The leads did not load.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});
