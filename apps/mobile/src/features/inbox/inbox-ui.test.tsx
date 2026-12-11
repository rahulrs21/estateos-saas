import type { MobileConversation, MobileConversationSummary, MobileMessage } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { inboxListPath } from "@/api/inbox";

import { ConversationRow } from "./conversation-row";
import { MessageBubble } from "./message-bubble";
import { blockedReason } from "./reply-rules";

jest.mock("@/auth/session", () => ({}));

const now = new Date("2026-12-09T10:00:00.000Z");
const conversation: MobileConversationSummary = {
  id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", channel: "WHATSAPP", title: "Omar Haddad", customerIdentity: "+971501234567", subject: null,
  status: "OPEN", priority: "NORMAL", lastMessageAt: "2026-12-09T09:00:00.000Z", preview: "Is the villa available?", unreadCount: 3,
  optedOut: false, assignee: null, lead: { id: "33333333-3333-4333-8333-333333333333", name: "Omar Haddad" }, adHeadline: null,
};

describe("ConversationRow", () => {
  it("reads as one button with who, the channel, unread count and the latest message", async () => {
    const onPress = jest.fn();
    await render(<ConversationRow conversation={conversation} onPress={onPress} now={now} />);
    await fireEvent.press(screen.getByRole("button", { name: "Omar Haddad, WhatsApp, 3 unread, Is the villa available?, unassigned" }));
    expect(onPress).toHaveBeenCalledWith(conversation.id);
    expect(screen.getByText("3")).toBeOnTheScreen();
  });
});

describe("MessageBubble", () => {
  const message: MobileMessage = {
    id: "m1", direction: "OUTBOUND", type: "TEXT", text: "Yes, viewings on Saturday.", redacted: false, hasHtml: false,
    deliveryStatus: "READ", createdAt: "2026-12-09T06:41:00.000Z", author: "Aisha Rahman", attachments: [],
  };

  it("shows the team's message with its author, Dubai time and delivery", async () => {
    await render(<MessageBubble message={message} />);
    expect(screen.getByText("Yes, viewings on Saturday.")).toBeOnTheScreen();
    expect(screen.getByText(/10:41 AM · /)).toBeOnTheScreen();
    expect(screen.getByText("Aisha Rahman")).toBeOnTheScreen();
  });

  it("never shows text removed under retention rules, and names files", async () => {
    await render(<MessageBubble message={{ ...message, direction: "INBOUND", text: null, redacted: true, author: null, attachments: [{ id: "a1", fileName: "plan.pdf", mimeType: "application/pdf", sizeBytes: 2048, available: true, downloading: false }] }} />);
    expect(screen.getByText("Removed under the company's message retention rules.")).toBeOnTheScreen();
    expect(screen.getByText("plan.pdf")).toBeOnTheScreen();
    expect(screen.getByText("2.0 KB · open on the web")).toBeOnTheScreen();
  });
});

describe("reply rules", () => {
  const data = (overrides: { conversation?: Partial<MobileConversation["conversation"]>; composer?: Partial<MobileConversation["composer"]> }) => ({
    companyId: "c1",
    conversation: { ...conversation, revision: 1, contact: null, lead: null, channelName: null, serviceWindow: { open: true, closesAt: "2026-12-10T09:00:00.000Z" }, ...overrides.conversation },
    permissions: { me: "m", assignOthers: true, takeForSelf: false, statuses: [] },
    composer: { sendMode: "WHATSAPP", approvalRequired: false, templateOnly: false, templates: false, note: "WhatsApp (test mode)", ...overrides.composer },
    openReplies: 0,
    notes: [],
  }) as MobileConversation;

  it("lets the member write when the server allows a free-form reply", () => {
    expect(blockedReason(data({}))).toBeNull();
  });

  it("explains each reason the message box is closed", () => {
    expect(blockedReason(data({ conversation: { optedOut: true } }))?.text).toMatch(/opted out/);
    expect(blockedReason(data({ composer: { sendMode: null, note: "Sending is not connected." } }))?.text).toBe("Sending is not connected.");
    expect(blockedReason(data({ composer: { templateOnly: true }, conversation: { serviceWindow: { open: false, closesAt: "2026-12-08T09:00:00.000Z" } } }))?.text)
      .toBe("WhatsApp's 24-hour reply window is closed (it closed 8 Dec 2026, 1:00 PM). Only an approved template can be sent now; send one from EstateOS on the web.");
    const withTemplates = blockedReason(data({ composer: { templateOnly: true, templates: true }, conversation: { serviceWindow: { open: false, closesAt: null } } }));
    expect(withTemplates).toEqual({ icon: "clock", text: "WhatsApp's 24-hour reply window is closed. Only an approved template can be sent now.", template: true });
  });
});

describe("inbox requests", () => {
  it("asks for a view, a search and the next page", () => {
    expect(inboxListPath({ view: "MINE", search: " villa " }, "eyJhdCI6IjIwMjYifQ")).toBe("/api/mobile/inbox?view=MINE&search=villa&cursor=eyJhdCI6IjIwMjYifQ");
    expect(inboxListPath({ view: "ALL", search: "" }, null)).toBe("/api/mobile/inbox?view=ALL");
    expect(inboxListPath({ view: "ALL", search: "" }, null, true)).toBe("/api/mobile/inbox?view=ALL&includeSimulated=1");
  });
});
