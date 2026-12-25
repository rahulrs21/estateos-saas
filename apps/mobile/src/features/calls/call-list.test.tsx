import type { MobileCallDetail, MobileCallList, MobileCallRow } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import CallEditScreen from "@/app/(app)/call-edit";
import CallScreen from "@/app/(app)/call/[callId]";
import CallsScreen from "@/app/(app)/calls";

import { callItems, missedCall } from "./call-model";

const callId = "55555555-5555-4555-8555-555555555555";
const leadId = "33333333-3333-4333-8333-333333333333";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockUpdate = jest.fn();
const mockPlace = jest.fn();
let mockParams: Record<string, string> = {};
let mockScopes: unknown[] = [];
let mockMenu: { title?: string; actions: { label: string; onPress: () => void }[] } | null = null;
let mockList: Record<string, unknown>;
let mockCall: Record<string, unknown>;
let mockHistory: unknown;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  usePreventRemove: () => () => undefined,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("@/components/ui/action-sheet", () => ({ useActionSheet: () => ({ show: (request: typeof mockMenu) => { mockMenu = request; }, sheet: null }) }));
jest.mock("@/features/calls/place-call", () => ({ placeCall: (...args: unknown[]) => mockPlace(...args) }));
jest.mock("@/api/calls", () => ({
  useCalls: (_company: string, scope: unknown) => { mockScopes.push(scope); return mockList; },
  useCall: () => mockCall,
  useCallHistory: () => ({ data: mockHistory }),
  useUpdateCall: () => ({ mutate: mockUpdate, isPending: false }),
}));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (screenUnderTest: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{screenUnderTest}</SafeAreaProvider>);

const call = (overrides: Partial<MobileCallRow> = {}): MobileCallRow => ({
  id: callId, direction: "OUTBOUND", callStatus: "COMPLETED", outcome: "INTERESTED", startedAt: new Date().toISOString(), durationSeconds: 240, notes: "Wants a sea view",
  followUpRequired: false, followUp: null, agent: "Sara", answered: true, source: "MANUAL", callType: "FOLLOW_UP", number: "+971 50 123 4567",
  lead: { id: leadId, fullName: "Huda Al Kaabi" }, contact: null, canEdit: true, revision: 2, ...overrides,
});
const detail = (overrides: Partial<MobileCallDetail> = {}): MobileCallDetail => ({ ...call(), answeredAt: null, endedAt: null, provider: null, line: null, issues: [], viewing: null, ...overrides });
const page = (calls: MobileCallRow[], overrides: Partial<MobileCallList> = {}): MobileCallList => ({ calls, total: calls.length, offset: 0, hasMore: false, agents: [], companyWide: false, ...overrides });
const loaded = (data: MobileCallList) => ({ data: { pages: [data] }, isPending: false, isError: false, error: null, refetch: jest.fn(), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn() });

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {}; mockScopes = []; mockMenu = null;
  mockList = loaded(page([call()]));
  mockCall = { data: detail(), isError: false, refetch: jest.fn() };
  mockHistory = { subject: { name: "Huda", archived: false }, numbers: [{ choice: "PRIMARY", number: "+971 50 123 4567", doNotCall: true, noMarketing: false }], calls: [], total: 0 };
});

describe("Call list model", () => {
  it("groups calls by Dubai day and lists a call that moved between pages once", () => {
    const now = new Date("2026-12-24T08:00:00.000Z");
    const items = callItems([
      call({ id: "a", startedAt: "2026-12-24T07:00:00.000Z" }), call({ id: "b", startedAt: "2026-12-23T21:00:00.000Z" }), call({ id: "b", startedAt: "2026-12-23T21:00:00.000Z" }), call({ id: "c", startedAt: "2026-12-23T10:00:00.000Z" }),
    ], now);
    expect(items.map(item => (item.type === "day" ? item.label : item.call.id))).toEqual(["Today", "a", "b", "Yesterday", "c"]);
  });

  it("calls only an ended incoming call nobody answered missed", () => {
    expect(missedCall({ direction: "INBOUND", callStatus: "NO_ANSWER", answered: false })).toBe(true);
    expect(missedCall({ direction: "INBOUND", callStatus: "RINGING", answered: false })).toBe(false);
    expect(missedCall({ direction: "OUTBOUND", callStatus: "NO_ANSWER", answered: false })).toBe(false);
  });
});

describe("Calls", () => {
  it("says whose calls an agent sees, offers no agent filter, and opens a call", async () => {
    await show(<CallsScreen />);
    expect(screen.getByText("1 call, yours and on your leads")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Agent, any" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Huda Al Kaabi, Interested, Outgoing · 4 min/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/call/[callId]", params: { callId } });
  });

  it("lets owners and administrators filter by agent, and clears every filter at once", async () => {
    mockList = loaded(page([call()], { companyWide: true, agents: [{ id: "agent-1", name: "Sara" }] }));
    await show(<CallsScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Agent, any" }));
    expect(mockMenu?.actions.map(action => action.label)).toEqual(["Everyone", "Sara"]);
    await act(async () => mockMenu!.actions[1]!.onPress());
    expect(mockScopes.at(-1)).toMatchObject({ agent: "agent-1" });
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(mockScopes.at(-1)).toMatchObject({ agent: null });
  });

  it("lists one customer's calls without filters", async () => {
    mockParams = { kind: "LEAD", id: leadId, name: "Huda Al Kaabi" };
    await show(<CallsScreen />);
    expect(mockScopes.at(-1)).toEqual({ kind: "LEAD", id: leadId });
    expect(screen.getByText("1 call with Huda Al Kaabi")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Status, any" })).toBeNull();
  });

  it("says there is no internet instead of loading without end, and keeps what loaded last", async () => {
    mockList = { ...loaded(page([])), data: undefined, isPending: true, fetchStatus: "paused" };
    const waiting = await show(<CallsScreen />);
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    await waiting.unmount();
    mockList = { ...loaded(page([call()])), fetchStatus: "paused" };
    await show(<CallsScreen />);
    expect(screen.getByText("No internet. This is what loaded last.")).toBeOnTheScreen();
    expect(screen.queryByText("No Internet")).toBeNull();
  });

  it("explains an empty list, and shows the server's reason and a retry when it fails", async () => {
    mockList = loaded(page([]));
    await show(<CallsScreen />);
    expect(screen.getByText("No Calls")).toBeOnTheScreen();
    mockList = { ...loaded(page([])), data: undefined, isError: true, error: new ApiError(403, "PERMISSION_DENIED", "Not allowed.") };
    await show(<CallsScreen />);
    expect(screen.getByText("Not allowed.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Try Again"));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});

describe("Call", () => {
  beforeEach(() => { mockParams = { callId }; });

  it("offers Edit only to who may change it", async () => {
    await show(<CallScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/call-edit", params: { callId } });
    mockCall = { ...mockCall, data: detail({ canEdit: false }) };
    await show(<CallScreen />);
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("calls again only once it knows whether the number may be called", async () => {
    await show(<CallScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Call Again" }));
    expect(mockPlace).toHaveBeenCalledWith(expect.objectContaining({ subject: { kind: "LEAD", id: leadId }, doNotCall: true }));
    mockHistory = undefined;
    await show(<CallScreen />);
    expect(screen.queryByRole("button", { name: "Call Again" })).toBeNull();
  });
});

describe("Edit call", () => {
  beforeEach(() => { mockParams = { callId }; });

  it("saves the outcome, notes and follow-up on the version it opened with, and says what a refusal means", async () => {
    await show(<CallEditScreen />);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Asked not to be called" }));
    expect(screen.getByText("This adds the number to your company's do-not-call list.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("switch", { name: "Follow-up needed" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(mockUpdate.mock.calls[0][0]).toEqual({ expectedRevision: 2, outcome: "DO_NOT_CALL_REQUESTED", notes: "Wants a sea view", followUpRequired: true });
    await act(async () => mockUpdate.mock.calls[0][1].onError(new ApiError(409, "CONFLICT", "The call changed. Reload it.")));
    expect(screen.getByText("The call changed. Reload it.")).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("has no outcome for a call nobody answered", async () => {
    mockCall = { ...mockCall, data: detail({ callStatus: "NO_ANSWER", outcome: null, answered: false }) };
    await show(<CallEditScreen />);
    expect(screen.queryByText("What They Said")).toBeNull();
  });
});
