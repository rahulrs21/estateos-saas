import type { MobileConversation } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";

import ConversationManageScreen from "@/app/(app)/conversation-manage";

const mockState = jest.fn();
const mockAssign = jest.fn();
let mockData: MobileConversation;

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ conversationId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" }) }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "ProPixel", role: "OWNER" } }) }));
jest.mock("@/api/inbox", () => ({
  useConversation: () => ({ data: mockData }),
  useConversationState: () => ({ mutate: mockState, isPending: false }),
  useAssignConversation: () => ({ mutate: mockAssign, isPending: false }),
  useInboxAssignees: (_company: string, enabled: boolean) => ({ isPending: false, data: enabled ? [{ id: "m1", name: "Aisha Rahman", role: "AGENT" }, { id: "me", name: "Sam Lee", role: "MANAGER" }] : undefined }),
}));

const base = (permissions: Partial<MobileConversation["permissions"]>): MobileConversation => ({
  companyId: "c1",
  conversation: {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", channel: "WHATSAPP", title: "Omar Haddad", customerIdentity: "+971501234567", subject: null,
    status: "OPEN", priority: "NORMAL", lastMessageAt: "2026-12-09T09:00:00.000Z", preview: null, unreadCount: 0, optedOut: false,
    assignee: { id: "m1", name: "Aisha Rahman" }, lead: null, adHeadline: null, revision: 3, contact: null, channelName: null, serviceWindow: null,
  },
  permissions: { me: "me", assignOthers: false, takeForSelf: false, statuses: ["PENDING", "RESOLVED", "CLOSED"], ...permissions },
  composer: { sendMode: "WHATSAPP", approvalRequired: false, templateOnly: false, note: "" },
  openReplies: 0,
});

beforeEach(() => { mockState.mockClear(); mockAssign.mockClear(); });

describe("Manage conversation", () => {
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
});
