import type { MobileLeadList, MobileLeadSummary } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { LeadListFilters } from "@/api/leads";
import PipelineScreen from "@/app/(app)/pipeline";

const mockPush = jest.fn();
type ListState = { data?: { pages: MobileLeadList[] }; isPending: boolean; isError: boolean; error: unknown; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: jest.Mock; refetch: jest.Mock };
let mockLists: Record<string, ListState> = {};

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() }, useFocusEffect: () => undefined }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/api/leads", () => ({
  ...jest.requireActual("@/api/leads"),
  useLeadList: (_companyId: string, filters: LeadListFilters) => mockLists[filters.status || "ALL"]!,
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const stages: MobileLeadList["stages"] = [{ status: "NEW", name: "New enquiry" }, { status: "QUALIFIED", name: "Qualified" }, { status: "WON", name: "Won" }];

const lead = (id: string, name: string, status: MobileLeadSummary["status"], amount: number | null): MobileLeadSummary => ({
  id, name, phone: null, email: null, status, stage: status, priority: "NORMAL", assignee: null, interest: null, budget: null, location: null,
  channel: null, campaign: null, followUpAt: null, createdAt: "2026-12-01T06:00:00.000Z", archived: false, contactId: null,
  topBudget: amount == null ? null : { amount, currency: "AED" },
});
const list = (leads: MobileLeadSummary[], total: number, hasNext = false): ListState => ({
  data: { pages: [{ companyId: "c1", membershipId: "m1", role: "OWNER", leads, total, page: 1, hasNext, metrics: { total, new: 0, qualified: 0, won: 0 }, stages, assignees: [] }] },
  isPending: false, isError: false, error: null, hasNextPage: hasNext, isFetchingNextPage: false, fetchNextPage: jest.fn(), refetch: jest.fn(),
});

beforeEach(() => {
  mockPush.mockClear();
  mockLists = {
    ALL: list([], 52),
    NEW: list([lead("33333333-3333-4333-8333-333333333331", "Layla Haddad", "NEW", 2000000), lead("33333333-3333-4333-8333-333333333332", "Omar Saeed", "NEW", 1500000)], 30, true),
    QUALIFIED: list([lead("33333333-3333-4333-8333-333333333333", "Huda Al Kaabi", "QUALIFIED", null)], 1),
    WON: list([], 0),
  };
});

const renderBoard = () => render(<SafeAreaProvider initialMetrics={metrics}><PipelineScreen /></SafeAreaProvider>);

describe("Pipeline", () => {
  it("shows a column per stage in pipeline order, with the count and the value so far", async () => {
    await renderBoard();
    expect(screen.getByText("52 leads · 3 stages")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "New enquiry, 30 leads, worth AED 3.5M or more" })).toBeOnTheScreen();
    expect(screen.getByText("AED 3.5M+")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Qualified, 1 lead" })).toBeOnTheScreen();
    // Qualified has a lead without a budget, Won has no leads: neither has a value.
    expect(screen.getAllByText("No budgets yet")).toHaveLength(2);
  });

  it("offers a summary and a question from the header", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await renderBoard();
    await fireEvent.press(screen.getByRole("button", { name: "AI for your pipeline" }));
    expect(sheet.mock.calls[0]?.[0].options).toEqual(["Summarize with AI", "Ask a Question", "Cancel"]);
    sheet.mock.calls[0]?.[1](0);
    expect(mockPush).toHaveBeenLastCalledWith("/pipeline-summary");
    sheet.mock.calls[0]?.[1](1);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/ask-about", params: { kind: "pipeline", name: "" } });
  });

  it("says when a stage is empty, and opens a lead from its card", async () => {
    await renderBoard();
    expect(screen.getByText("No leads at this stage")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /^Huda Al Kaabi/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: "33333333-3333-4333-8333-333333333333", from: "card" } });
  });
});
