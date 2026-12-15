import type { MobileConversationSummary, MobileInboxList } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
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
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "MANAGER" } }) }));
jest.mock("@/api/inbox", () => ({ useInboxList: (_companyId: string, filters: InboxFilters) => { mockFilters.push(filters); return mockList; } }));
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
      id: "c-huda", title: "Huda Al Kaabi", initials: "HA", unread: true, time: "10:12 AM",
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
    mockList = { ...base, data: { pages: [page([conversation({}), emma, unknown])] } };
  });

  it("lists conversations, and opens one in Chat", async () => {
    await renderInbox();
    expect(screen.getByText("Needs matching")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Huda Al Kaabi, unread, 10:12 AM, Saturday works. Is the 3-bed still available?, WhatsApp" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/chat/[conversationId]", params: { conversationId: "c-huda" } });
  });

  it("asks for the chosen queue, and a filter from a link replaces it until a segment is picked", async () => {
    await renderInbox();
    await fireEvent(screen.getByLabelText("Queue"), "change", { nativeEvent: { selectedSegmentIndex: 2 } });
    expect(mockFilters.at(-1)?.view).toBe("UNASSIGNED");
    mockParams = { filter: "UNREAD" };
    await renderInbox();
    expect(mockFilters.at(-1)?.view).toBe("UNREAD");
    expect(screen.getByText("Unread")).toBeOnTheScreen();
    await fireEvent(screen.getAllByLabelText("Queue").at(-1)!, "change", { nativeEvent: { selectedSegmentIndex: 1 } });
    expect(mockSetParams).toHaveBeenCalledWith({ filter: "" });
  });

  it("says when there is nothing, and offers a retry when the inbox fails", async () => {
    mockList = { ...base, data: { pages: [page([])] } };
    const { rerender } = await renderInbox();
    expect(screen.getByText("No Conversations")).toBeOnTheScreen();
    mockList = { ...base, data: undefined, isError: true, error: new Error("offline") };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><InboxScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});
