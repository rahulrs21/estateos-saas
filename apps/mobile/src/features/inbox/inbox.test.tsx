import type { MobileConversationSummary, MobileInboxList } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { InboxFilters } from "@/api/inbox";
import InboxScreen from "@/app/(app)/(tabs)/inbox/index";

import { inboxFilterFrom, inboxRow, inboxView } from "./inbox-model";

const mockPush = jest.fn();
const mockSetParams = jest.fn();
let mockParams: { filter?: string } = {};
let mockFilters: InboxFilters[] = [];
let mockList: Record<string, unknown> & { data?: { pages: MobileInboxList[] }; isPending: boolean; isError: boolean; error: unknown; dataUpdatedAt: number; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), setParams: (...args: unknown[]) => mockSetParams(...args) },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "MANAGER" } }) }));
jest.mock("@/api/inbox", () => ({ useInboxList: (_companyId: string, filters: InboxFilters) => { mockFilters.push(filters); return mockList; } }));
let mockCounts: { UNREAD: number; MINE: number; UNASSIGNED: number } | undefined;
jest.mock("@/api/queries", () => ({ useInboxCounts: () => ({ data: mockCounts }) }));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const now = new Date("2026-12-15T08:00:00.000Z"); // 12 PM in Dubai
const conversation = (overrides: Partial<MobileConversationSummary>): MobileConversationSummary => ({
  id: "c-huda", channel: "WHATSAPP", title: "Huda Al Kaabi", customerIdentity: "+447700900047", subject: null, status: "OPEN", priority: "NORMAL",
  lastMessageAt: "2026-12-15T06:12:00.000Z", preview: "Saturday works. Is the 3-bed still available?", unreadCount: 1, optedOut: false,
  assignee: { id: "m1", name: "Rahul DXB" }, lead: { id: "l1", name: "Huda Al Kaabi" }, adHeadline: null, needsMatching: false, ...overrides,
});
const emma = conversation({ id: "c-emma", channel: "EMAIL", title: "Emma Johansson", subject: "Re: Viewing confirmation", preview: "Thanks, see you then", unreadCount: 0, lastMessageAt: "2026-11-25T08:00:00.000Z" });
const unknown = conversation({ id: "c-unknown", title: "+971501112233", preview: "Hello?", unreadCount: 0, assignee: null, lead: null, needsMatching: true, lastMessageAt: "2026-11-23T08:00:00.000Z" });

const page = (conversations: MobileConversationSummary[]): MobileInboxList => ({ companyId: "c1", view: "ALL", role: "MANAGER", conversations, nextCursor: null });

describe("Inbox model", () => {
  it("writes rows as the design does", () => {
    expect(inboxRow(conversation({}), now)).toEqual({
      id: "c-huda", title: "Huda Al Kaabi", initials: "HA", unread: true, unreadCount: 1, time: "10:12 AM",
      preview: "Saturday works. Is the 3-bed still available?", channel: { label: "WhatsApp", color: "successText" }, detail: null,
    });
    expect(inboxRow(emma, now)).toMatchObject({ preview: "Re: Viewing confirmation", channel: { label: "Email", color: "infoText" }, time: "25 Nov" });
    expect(inboxRow(conversation({ channel: "WEBSITE", assignee: null }), now)).toMatchObject({ channel: { label: "Website", color: "purpleText" }, detail: "Unassigned" });
    expect(inboxRow(unknown, now)).toMatchObject({ initials: null, channel: { label: "Needs matching", color: "warningText" }, detail: null });
  });

  it("lets a filter override the segment", () => {
    expect(inboxView(1, null)).toBe("MINE");
    expect(inboxView(1, "UNREAD")).toBe("UNREAD");
    expect(inboxFilterFrom("NEEDS_MATCHING")).toBe("NEEDS_MATCHING");
    expect(inboxFilterFrom("MINE")).toBeNull();
  });
});

describe("Inbox screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderInbox = () => render(<SafeAreaProvider initialMetrics={metrics}><InboxScreen /></SafeAreaProvider>);
  const base = { isPending: false, isError: false, error: null, dataUpdatedAt: now.getTime(), hasNextPage: false, isFetchingNextPage: false, refetch: jest.fn(), fetchNextPage: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockFilters = [];
    mockCounts = { UNREAD: 3, MINE: 4, UNASSIGNED: 12 };
    mockList = { ...base, data: { pages: [page([conversation({}), emma, unknown])] } };
  });

  it("lists conversations as cards, with the unread count in the header, and opens one in Chat", async () => {
    await renderInbox();
    expect(screen.getByText("3 unread")).toBeOnTheScreen();
    expect(screen.getByText("Needs matching")).toBeOnTheScreen();
    expect(screen.getByText("Unassigned")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Huda Al Kaabi, unread, 10:12 AM, Saturday works. Is the 3-bed still available?, WhatsApp" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/chat/[conversationId]", params: { conversationId: "c-huda" } });
  });

  it("asks for the queue chosen from the pills, with their counts", async () => {
    await renderInbox();
    expect(screen.getByRole("tab", { name: "All" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Unassigned, 12" }));
    expect(mockFilters.at(-1)?.view).toBe("UNASSIGNED");
  });

  it("picks a filter from the filter button's sheet, and a pill clears it", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await renderInbox();
    await fireEvent.press(screen.getByRole("button", { name: "Filter" }));
    expect(sheet.mock.calls[0]?.[0].options).toEqual(["No Filter", "Unread", "Needs Matching", "Open", "Pending", "Resolved", "Cancel"]);
    await act(async () => { sheet.mock.calls[0]?.[1](1); });
    expect(mockSetParams).toHaveBeenCalledWith({ filter: "UNREAD" });

    mockParams = { filter: "UNREAD" };
    await renderInbox();
    expect(mockFilters.at(-1)?.view).toBe("UNREAD");
    expect(screen.getByText("Showing: Unread")).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: "Filter, Unread" }).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getAllByRole("tab", { name: "Mine, 4" }).at(-1)!);
    expect(mockSetParams).toHaveBeenCalledWith({ filter: "" });
  });

  it("says when everything is read", async () => {
    mockCounts = { UNREAD: 0, MINE: 0, UNASSIGNED: 0 };
    await renderInbox();
    expect(screen.getByText("All caught up")).toBeOnTheScreen();
  });

  it("says there is no internet instead of passing the last results off as a new search's", async () => {
    mockList = { ...mockList, fetchStatus: "paused", isPlaceholderData: true };
    const waiting = await renderInbox();
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    expect(screen.queryByText("Emma Johansson")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
    await waiting.unmount();
    // The right results that could not be refreshed stay, with a note.
    mockList = { ...mockList, isPlaceholderData: false };
    await renderInbox();
    expect(screen.getByText("Emma Johansson")).toBeOnTheScreen();
    expect(screen.getByText("No internet. This is what loaded last.")).toBeOnTheScreen();
  });

  it("says when there is nothing, and offers a retry when the inbox fails", async () => {
    mockList = { ...base, data: { pages: [page([])] } };
    const { rerender } = await renderInbox();
    expect(screen.getByText("Inbox Zero")).toBeOnTheScreen();
    mockList = { ...base, data: undefined, isError: true, error: new Error("offline") };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><InboxScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});
