import type { MobileApproval } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import ApprovalRejectScreen from "@/app/(app)/approval-reject";
import ApprovalsScreen from "@/app/(app)/approvals";

const hash = "a".repeat(64);
const leadId = "33333333-3333-4333-8333-333333333333";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockDecide = jest.fn();
const mockToast = jest.fn();
let mockRole = "OWNER";
let mockQueries: unknown[] = [];
let mockList: Record<string, unknown>;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ approvalId: "a1" }),
  usePreventRemove: () => () => undefined,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: mockRole } }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/api/approvals", () => ({
  useApprovals: (_company: string, view: string, enabled: boolean) => { mockQueries.push([view, enabled]); return mockList; },
  useDecideApproval: () => ({ mutate: mockDecide, isPending: false, variables: undefined }),
}));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (element: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
const member = (displayName: string) => ({ email: `${displayName.toLowerCase()}@example.com`, userProfile: { displayName } });
const approval = (overrides: Partial<MobileApproval> = {}): MobileApproval => ({
  id: "a1", status: "PENDING", actionType: "lead.reassign", risk: "MEDIUM", targetType: "LEAD", targetId: leadId,
  requestedAt: new Date(Date.now() - 3_600_000).toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  snapshotHash: hash, approvedActionSnapshot: JSON.stringify({ action: { reason: "No contact for 3 days" } }),
  requestedBy: { displayName: "Rahul" }, lead: { id: leadId, fullName: "Huda Al Kaabi" }, fromMembership: member("Omar"), toMembership: member("Sara"),
  workflow: { name: "Idle leads" }, execution: { triggerType: "lead.created", triggeringEvent: null }, canDecide: true, selfApproval: false, ...overrides,
});
const list = (approvals: MobileApproval[]) => ({
  data: { pages: [{ role: "OWNER", approvals }] }, dataUpdatedAt: Date.now(), isPending: false, isError: false, error: null, fetchStatus: "idle",
  refetch: jest.fn(), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn(),
});

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "OWNER"; mockQueries = []; mockList = list([approval()]);
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => alert.mockRestore());

describe("Approvals", () => {
  it("shows the exact change and approves it with the hash of what was shown, after asking", async () => {
    await show(<ApprovalsScreen />);
    expect(screen.getByText("No contact for 3 days")).toBeOnTheScreen();
    expect(screen.getByText("Omar")).toBeOnTheScreen();
    expect(screen.getByText("Sara")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    expect(mockDecide).not.toHaveBeenCalled();
    const [, message, answers] = alert.mock.calls[0] as [string, string, { text: string; onPress?: () => void }[]];
    expect(message).toBe("Huda Al Kaabi goes from Omar to Sara.");
    await act(async () => answers.find(answer => answer.text === "Approve")?.onPress?.());
    expect(mockDecide.mock.calls[0][0]).toEqual({ approvalId: "a1", decision: "APPROVED", reason: "", snapshotHash: hash });
  });

  it("passes on the server's refusal", async () => {
    await show(<ApprovalsScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    await act(async () => alert.mock.calls[0][2][1].onPress());
    await act(async () => mockDecide.mock.calls[0][1].onError(new ApiError(409, "CONFLICT", "This approval was already decided.")));
    expect(alert).toHaveBeenLastCalledWith("The decision was not saved", "This approval was already decided.");
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("offers no buttons when the server says the member may not decide", async () => {
    mockList = list([approval({ canDecide: false, selfApproval: true })]);
    await show(<ApprovalsScreen />);
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
    expect(screen.getByText(/another owner or administrator must decide/)).toBeOnTheScreen();
  });

  it("tells an owner that approving their own request is recorded", async () => {
    mockList = list([approval({ selfApproval: true })]);
    await show(<ApprovalsScreen />);
    expect(screen.getByText(/audit log records/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Approve" })).toBeOnTheScreen();
  });

  it("shows decided requests with who decided, and no buttons", async () => {
    await show(<ApprovalsScreen />);
    mockList = list([approval({ status: "REJECTED", canDecide: false, decidedAt: new Date().toISOString(), approver: { displayName: "Lina" }, decisionReason: "Already in contact" })]);
    await fireEvent.press(screen.getByText("History"));
    expect(mockQueries.at(-1)).toEqual(["history", true]);
    expect(screen.getByText("Rejected")).toBeOnTheScreen();
    expect(screen.getByText("Lina")).toBeOnTheScreen();
    expect(screen.getByText("“Already in contact”")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("asks the server for nothing when an agent gets here", async () => {
    mockRole = "AGENT";
    await show(<ApprovalsScreen />);
    expect(mockQueries).toEqual([["pending", false]]);
    expect(screen.getByText("Not Available")).toBeOnTheScreen();
    expect(screen.queryByText("Huda Al Kaabi")).toBeNull();
  });

  it("opens the lead and the reason form", async () => {
    await show(<ApprovalsScreen />);
    await fireEvent.press(screen.getByRole("button", { name: /^Lead, Huda/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead/[leadId]", params: { leadId } });
    await fireEvent.press(screen.getByRole("button", { name: "Reject" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/approval-reject", params: { approvalId: "a1" } });
  });

  it("says when nothing waits, and offers another try after a failure", async () => {
    mockList = list([]);
    const view = await show(<ApprovalsScreen />);
    expect(screen.getByText("Nothing Waiting")).toBeOnTheScreen();
    await view.unmount();
    mockList = { ...list([]), data: undefined, isError: true, error: new ApiError(0, "OFFLINE", "You are offline.") };
    await show(<ApprovalsScreen />);
    expect(screen.getByText("You are offline.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Try Again"));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});

describe("Reject Request", () => {
  it("needs a reason, then sends it", async () => {
    await show(<ApprovalRejectScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Reject" }));
    expect(screen.getByText("Give a short reason for rejecting.")).toBeOnTheScreen();
    expect(mockDecide).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Why are you rejecting it?"), "  Already in contact ");
    await fireEvent.press(screen.getByRole("button", { name: "Reject" }));
    expect(mockDecide.mock.calls[0][0]).toEqual({ approvalId: "a1", decision: "REJECTED", reason: "Already in contact", snapshotHash: hash });
    await act(async () => mockDecide.mock.calls[0][1].onSuccess());
    expect(mockBack).toHaveBeenCalled();
  });

  it("says when the request is no longer waiting", async () => {
    mockList = list([]);
    await show(<ApprovalRejectScreen />);
    expect(screen.getByText("This request is no longer waiting.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
  });
});
