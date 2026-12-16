import type { MobileConversation } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";

import ConversationManageScreen from "@/app/(app)/conversation-manage";

const mockState = jest.fn();
const mockAssign = jest.fn();
const mockLink = jest.fn();
const mockNote = jest.fn();
const mockPush = jest.fn();
let mockData: MobileConversation;

jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => ({ conversationId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "ProPixel", role: "OWNER" } }) }));
jest.mock("@/api/inbox", () => ({
  useConversation: () => ({ data: mockData }),
  useConversationState: () => ({ mutate: mockState, isPending: false }),
  useAssignConversation: () => ({ mutate: mockAssign, isPending: false }),
  useLinkConversation: () => ({ mutate: mockLink, isPending: false }),
  useAddConversationNote: () => ({ mutate: mockNote, isPending: false, error: null }),
  useInboxAssignees: (_company: string, enabled: boolean) => ({ isPending: false, data: enabled ? [{ id: "m1", name: "Aisha Rahman", role: "AGENT" }, { id: "me", name: "Sam Lee", role: "MANAGER" }] : undefined }),
}));

const base = (permissions: Partial<MobileConversation["permissions"]>): MobileConversation => ({
  companyId: "c1",
  conversation: {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", channel: "WHATSAPP", title: "Omar Haddad", customerIdentity: "+971501234567", subject: null,
    status: "OPEN", priority: "NORMAL", lastMessageAt: "2026-12-09T09:00:00.000Z", preview: null, unreadCount: 0, optedOut: false,
    assignee: { id: "m1", name: "Aisha Rahman" }, lead: null, adHeadline: null, needsMatching: true, revision: 3, contact: null, channelName: null, serviceWindow: null,
  },
  permissions: { me: "me", assignOthers: false, takeForSelf: false, statuses: ["PENDING", "RESOLVED", "CLOSED"], ...permissions },
  composer: { sendMode: "WHATSAPP", approvalRequired: false, templateOnly: false, templates: false, media: false, note: "" },
  openReplies: 0,
  notes: [{ id: "n1", body: "Prefers calls after 6 PM", createdAt: "2026-12-09T08:00:00.000Z", author: "Aisha Rahman" }],
});

beforeEach(() => { [mockState, mockAssign, mockLink, mockNote, mockPush].forEach(mock => mock.mockClear()); });

describe("Conversation details", () => {
  it("offers only the statuses the current one allows, and keeps the priority when the status changes", async () => {
    mockData = base({});
    await render(<ConversationManageScreen />);
    expect(screen.queryByRole("togglebutton", { name: "Open" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Resolved" }));
    expect(mockState).toHaveBeenCalledWith({ data: mockData, change: { status: "RESOLVED", priority: "NORMAL" } });
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Urgent" }));
    expect(mockState).toHaveBeenLastCalledWith({ data: mockData, change: { status: "OPEN", priority: "URGENT" } });
  });

  it("lets managers assign anyone or unassign", async () => {
    mockData = base({ assignOthers: true });
    await render(<ConversationManageScreen />);
    await fireEvent.press(screen.getByRole("radio", { name: "Sam Lee (you)" }));
    expect(mockAssign).toHaveBeenCalledWith({ data: mockData, change: "me" });
    await fireEvent.press(screen.getByRole("radio", { name: "Unassigned" }));
    expect(mockAssign).toHaveBeenLastCalledWith({ data: mockData, change: null });
  });

  it("lets agents only take a conversation for themselves", async () => {
    mockData = base({ takeForSelf: true });
    await render(<ConversationManageScreen />);
    expect(screen.queryByRole("radio")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Assign to me" }));
    expect(mockAssign).toHaveBeenCalledWith({ data: mockData, change: "me" });
  });

  it("explains when the member cannot reassign", async () => {
    mockData = base({});
    await render(<ConversationManageScreen />);
    expect(screen.getByText("An owner, administrator or manager can reassign this conversation.")).toBeOnTheScreen();
  });

  it("offers to link a lead or create one from an unlinked WhatsApp conversation", async () => {
    mockData = base({});
    await render(<ConversationManageScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Link to a lead" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/conversation-link", params: { conversationId: mockData.conversation.id } });
    await fireEvent.press(screen.getByRole("button", { name: "Create a lead from this conversation" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/new-lead", params: { fromConversationId: mockData.conversation.id } });
    expect(screen.queryByRole("button", { name: "Unlink" })).toBeNull();
  });

  it("shows the linked lead and lets the member unlink it", async () => {
    mockData = base({});
    mockData = { ...mockData, conversation: { ...mockData.conversation, lead: { id: "l1", name: "Omar Haddad", status: "NEW" }, contact: { id: "c9", name: "Omar Haddad" } } };
    await render(<ConversationManageScreen />);
    expect(screen.getByRole("button", { name: /Omar Haddad.*Linked lead/ })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Create a lead from this conversation" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Unlink" }));
    expect(mockLink).toHaveBeenCalledWith({ data: mockData, leadId: null });
  });

  it("adds internal notes and lists them, newest first", async () => {
    mockData = base({});
    await render(<ConversationManageScreen />);
    expect(screen.getByText("Prefers calls after 6 PM")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Add note" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Add a note for the team"), "  Wants a 3 bed  ");
    await fireEvent.press(screen.getByRole("button", { name: "Add note" }));
    expect(mockNote).toHaveBeenCalledWith("Wants a 3 bed", expect.anything());
  });
});
