import type { MobileConversation, MobileMessage } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import ChatScreen from "@/app/(app)/chat/[conversationId]";

import { chatInitials, messageBody, systemLine, threadRows } from "./chat-model";

const conversationId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockSend = jest.fn();
const mockDraft = jest.fn();
const mockMarkRead = jest.fn();
let mockConversation: { data?: MobileConversation; isError: boolean; error: unknown; refetch: jest.Mock };
let mockMessages: { data?: { pages: { messages: MobileMessage[] }[] }; isPending: boolean; isError: boolean; hasNextPage: boolean; isFetchingNextPage: boolean };

const mockTakePhoto = jest.fn();
jest.mock("@/auth/session", () => ({ useSession: () => ({ api: {} }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  useLocalSearchParams: () => ({ conversationId }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/lib/photos", () => ({ photosAvailable: () => true, takePhoto: () => mockTakePhoto() }));
jest.mock("expo-blur", () => ({ BlurView: () => null }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/queries", () => ({ useInboxCounts: () => ({ data: { UNREAD: 1 } }) }));
jest.mock("@/api/inbox", () => ({
  ...jest.requireActual("@/api/inbox"),
  useConversation: () => mockConversation,
  useMessages: () => mockMessages,
  useMarkRead: () => ({ mutate: mockMarkRead }),
  useAssignConversation: () => ({ mutate: jest.fn() }),
  useSendReply: () => ({ mutate: mockSend, isPending: false }),
  useSendFile: () => ({ mutate: jest.fn(), isPending: false }),
  useDraftReply: () => ({ mutate: mockDraft, isPending: false }),
}));

const now = new Date("2026-12-15T06:00:00.000Z"); // 10 AM in Dubai
const message = (overrides: Partial<MobileMessage>): MobileMessage => ({
  id: "m1", direction: "INBOUND", type: "TEXT", text: "We loved the townhouse at Yas Gardens.", redacted: false, hasHtml: false,
  deliveryStatus: "RECEIVED", createdAt: "2026-12-15T05:58:00.000Z", author: null, attachments: [], ...overrides,
});
const reply = message({ id: "m2", direction: "OUTBOUND", text: "Of course! Saturday 11 AM or Sunday 4 PM?", deliveryStatus: "DELIVERED", author: "Rahul DXB", createdAt: "2026-12-15T06:01:00.000Z" });
const older = message({ id: "m0", direction: "OUTBOUND", text: "Hello Huda", deliveryStatus: "READ", createdAt: "2026-12-14T08:00:00.000Z" });

const data = (overrides: { conversation?: Partial<MobileConversation["conversation"]>; composer?: Partial<MobileConversation["composer"]> } = {}): MobileConversation => ({
  companyId: "c1",
  conversation: {
    id: conversationId, channel: "WHATSAPP", title: "Huda Al Kaabi", customerIdentity: "+447700900047", subject: null, status: "OPEN", priority: "NORMAL",
    lastMessageAt: "2026-12-15T06:01:00.000Z", preview: null, unreadCount: 1, optedOut: false, assignee: { id: "m1", name: "Rahul DXB" },
    lead: { id: "33333333-3333-4333-8333-333333333333", name: "Huda Al Kaabi", status: "VIEWING_COMPLETED" }, adHeadline: null, needsMatching: false,
    revision: 2, contact: null, channelName: null, serviceWindow: { open: true, closesAt: "2026-12-16T03:00:00.000Z" }, ...overrides.conversation,
  },
  permissions: { me: "m1", assignOthers: false, takeForSelf: true, statuses: [] },
  composer: { sendMode: "WHATSAPP", approvalRequired: false, templateOnly: false, templates: true, media: true, note: "WhatsApp", ...overrides.composer },
  openReplies: 0,
  notes: [],
});

describe("Chat model", () => {
  it("orders newest first with day labels, and only the newest sent message says how it went", () => {
    const rows = threadRows([{ messages: [older, message({}), reply] }], now);
    expect(rows.map(row => (row.kind === "day" ? `[${row.label}]` : `${row.message.id}:${row.status ?? ""}`))).toEqual(["m2:Delivered", "m1:", "[Today]", "m0:", "[Yesterday]"]);
    const failed = threadRows([{ messages: [message({ id: "f", direction: "OUTBOUND", deliveryStatus: "FAILED" }), reply] }], now);
    expect(failed.find(row => row.key === "f")).toMatchObject({ status: "Not Delivered" });
  });

  it("says when the customer wrote and how long the WhatsApp window stays open", () => {
    expect(systemLine(data().conversation, now)).toEqual({ channel: "WhatsApp", when: "Today 7:00 AM", window: "Reply window open for 21 more hours" });
    expect(systemLine(data({ conversation: { serviceWindow: { open: false, closesAt: "2026-12-14T03:00:00.000Z" } } }).conversation, now).window).toBe("Reply window closed");
    expect(systemLine(data({ conversation: { channel: "EMAIL", serviceWindow: null } }).conversation, now)).toMatchObject({ channel: "Email", window: null });
  });

  it("never shows removed text, and names messages without any", () => {
    expect(messageBody(message({ text: null, redacted: true }))).toBe("Removed under the company's message retention rules.");
    expect(messageBody(message({ text: null, type: "AUDIO" }))).toBe("Voice message");
    expect(chatInitials("Huda Al Kaabi")).toBe("HA");
    expect(chatInitials("+971501112233")).toBeNull();
  });
});

describe("Chat screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderChat = () => render(<SafeAreaProvider initialMetrics={metrics}><ChatScreen /></SafeAreaProvider>);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now });
    mockConversation = { data: data(), isError: false, error: null, refetch: jest.fn() };
    mockMessages = { data: { pages: [{ messages: [message({}), reply] }] }, isPending: false, isError: false, hasNextPage: false, isFetchingNextPage: false };
  });
  afterEach(() => { jest.useRealTimers(); });

  it("shows the thread as in Messages, and reads the conversation once", async () => {
    await renderChat();
    expect(screen.getByRole("button", { name: "Inbox, 1 unread" })).toBeOnTheScreen();
    expect(screen.getByText("Reply window open for 21 more hours")).toBeOnTheScreen();
    expect(screen.getByText("Delivered")).toBeOnTheScreen();
    expect(mockMarkRead).toHaveBeenCalledTimes(1);
  });

  it("opens the lead from the name, and sends a typed reply", async () => {
    await renderChat();
    await fireEvent.press(screen.getByRole("button", { name: "Huda Al Kaabi" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: "33333333-3333-4333-8333-333333333333" } });
    await fireEvent.changeText(screen.getByLabelText("Reply"), "Yes, see you Saturday at 11 AM!");
    await fireEvent.press(screen.getByRole("button", { name: "Send" }));
    expect(mockSend.mock.calls[0]?.[0]).toEqual({ content: "Yes, see you Saturday at 11 AM!" });
  });

  it("drafts a reply only when asked, into the message box for review", async () => {
    await renderChat();
    expect(mockDraft).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Draft a Reply" }));
    await act(async () => { mockDraft.mock.calls[0]?.[1].onSuccess({ draft: "Yes, it's available. See you Saturday at 11 AM!" }); });
    expect(screen.getByLabelText("Reply")).toHaveDisplayValue("Yes, it's available. See you Saturday at 11 AM!");
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("gathers attachments, templates and details under +", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await renderChat();
    await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
    expect(sheet.mock.calls[0]?.[0].options).toEqual(["Take Photo", "Photo or Video", "Document", "WhatsApp Template", "Conversation Details", "Cancel"]);
    sheet.mock.calls[0]?.[1](4);
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/conversation-manage", params: { conversationId } });
  });

  it("attaches a photo taken in the app, to send with a caption", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    sheet.mockClear();
    mockTakePhoto.mockResolvedValue({ status: "ok", photos: [{ file: {}, name: "photo-20261215-100000.jpg", mimeType: "image/jpeg", size: 900_000 }] });
    await renderChat();
    await fireEvent.press(screen.getByRole("button", { name: "Attach" }));
    await act(async () => { sheet.mock.calls[0]?.[1](0); });
    expect(screen.getByText("photo-20261215-100000.jpg")).toBeOnTheScreen();
    expect(screen.getByLabelText("Caption")).toBeOnTheScreen();
  });

  it("explains a closed message box and offers a template", async () => {
    mockConversation = { data: data({ composer: { templateOnly: true }, conversation: { serviceWindow: { open: false, closesAt: null } } }), isError: false, error: null, refetch: jest.fn() };
    await renderChat();
    expect(screen.queryByLabelText("Reply")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Choose a Template" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/conversation-template", params: { conversationId } });
  });
});
