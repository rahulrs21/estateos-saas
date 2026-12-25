import { normalizeTemplate } from "@estateos/shared/inbox";
import type { MobileConversation } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import ConversationTemplateScreen from "@/app/(app)/conversation-template";

const mockSend = jest.fn();
const mockReminder = normalizeTemplate({ name: "viewing_reminder", language: "en_US", status: "APPROVED", category: "UTILITY",
  components: [{ type: "BODY", text: "Hi {{1}}, this is {{2}} from {{3}}.", example: { body_text: [["Omar", "Aisha", "ProPixel"]] } }] })!;
const mockBrochure = normalizeTemplate({ name: "project_brochure", language: "en_US", status: "APPROVED", category: "MARKETING",
  components: [{ type: "HEADER", format: "DOCUMENT" }, { type: "BODY", text: "Here is the brochure." }] })!;

jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  useIsFocused: () => true, router: { back: jest.fn() }, useLocalSearchParams: () => ({ conversationId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("@/features/company/active-company", () => ({
  useActiveCompany: () => ({ company: { id: "c1", name: "ProPixel", role: "AGENT" }, me: { user: { uid: "u1", email: "aisha@example.test", displayName: "Aisha Rahman" } } }),
}));
jest.mock("@/api/inbox", () => ({
  useConversation: () => ({ data: mockConversation }),
  useConversationTemplates: () => ({ isPending: false, isError: false, data: { templates: [mockReminder, mockBrochure], others: [{ name: "summer_promo", language: "en", status: "REJECTED", reason: null }] } }),
  useSendReply: () => ({ mutate: mockSend, isPending: false }),
}));

const mockConversation: MobileConversation = {
  companyId: "c1",
  conversation: {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", channel: "WHATSAPP", title: "Omar Haddad", customerIdentity: "+971501234567", subject: null,
    status: "OPEN", priority: "NORMAL", lastMessageAt: "2026-12-09T09:00:00.000Z", preview: null, unreadCount: 0, optedOut: false,
    assignee: null, lead: null, adHeadline: null, needsMatching: false, revision: 1, contact: { id: "c9", name: "Omar Haddad" }, channelName: null, serviceWindow: { open: false, closesAt: null },
  },
  permissions: { me: "m", assignOthers: false, takeForSelf: false, statuses: [] },
  composer: { sendMode: "WHATSAPP", approvalRequired: true, templateOnly: true, templates: true, media: false, note: "" },
  openReplies: 0,
  notes: [],
};

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = () => render(<SafeAreaProvider initialMetrics={metrics}><ConversationTemplateScreen /></SafeAreaProvider>);

describe("WhatsApp template", () => {
  beforeEach(() => mockSend.mockClear());

  it("lists approved templates, and leaves file-header and rejected ones to the web", async () => {
    await show();
    expect(screen.getByRole("button", { name: "Viewing reminder, en_US" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Project brochure, en_US, not available here" })).toBeDisabled();
    expect(screen.getByText("Summer promo (en): rejected in Meta")).toBeOnTheScreen();
  });

  it("fills the blanks with quick fills, shows what the customer receives, and sends the template", async () => {
    await show();
    await fireEvent.press(screen.getByRole("button", { name: "Viewing reminder, en_US" }));
    // Each blank has its own quick fills, in the blanks' order.
    await fireEvent.press(screen.getAllByRole("radio", { name: "First name" })[0]!);
    await fireEvent.press(screen.getAllByRole("radio", { name: "Your name" })[1]!);
    await fireEvent.press(screen.getByRole("button", { name: "Send for Approval" }));
    expect(mockSend).not.toHaveBeenCalled();
    expect(screen.getByText("Fill this in.")).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole("radio", { name: "Company" })[2]!);
    expect(screen.getByText("Hi Omar, this is Aisha Rahman from ProPixel.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Send for Approval" }));
    expect(mockSend).toHaveBeenCalledWith(
      { template: { name: "viewing_reminder", language: "en_US", values: { "BODY:1": "Omar", "BODY:2": "Aisha Rahman", "BODY:3": "ProPixel" } } },
      expect.anything(),
    );
  });
});
