import type { MobileConversation, MobileConversationSummary } from "@estateos/shared/mobile";

import { inboxListPath, refreshAfter, THREAD_REFRESH_MS } from "@/api/inbox";
import { cacheFileName } from "@/lib/files";

import { blockedReason } from "./reply-rules";

jest.mock("@/auth/session", () => ({}));

const conversation: MobileConversationSummary = {
  id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", channel: "WHATSAPP", title: "Omar Haddad", customerIdentity: "+971501234567", subject: null,
  status: "OPEN", priority: "NORMAL", lastMessageAt: "2026-12-09T09:00:00.000Z", preview: "Is the villa available?", unreadCount: 3,
  optedOut: false, assignee: null, lead: { id: "33333333-3333-4333-8333-333333333333", name: "Omar Haddad" }, adHeadline: null, needsMatching: false,
};

describe("reply rules", () => {
  const data = (overrides: { conversation?: Partial<MobileConversation["conversation"]>; composer?: Partial<MobileConversation["composer"]> }) => ({
    companyId: "c1",
    conversation: { ...conversation, revision: 1, contact: null, lead: null, channelName: null, serviceWindow: { open: true, closesAt: "2026-12-10T09:00:00.000Z" }, ...overrides.conversation },
    permissions: { me: "m", assignOthers: true, takeForSelf: false, statuses: [] },
    composer: { sendMode: "WHATSAPP", approvalRequired: false, templateOnly: false, templates: false, media: false, note: "WhatsApp (test mode)", ...overrides.composer },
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

describe("received files", () => {
  it("keep their extension in the cache and never leave the cache folder", () => {
    expect(cacheFileName("a1b2-c3", "Floor plan.PDF")).toBe("a1b2-c3.pdf");
    expect(cacheFileName("../../etc", "passwd")).toBe("etc");
    expect(cacheFileName("x", "no-extension")).toBe("x");
  });
});

describe("Refreshing a list", () => {
  it("waits longer the more pages are loaded, since each refresh asks for all of them", () => {
    expect([0, 1, 2, 6, 40].map(pages => refreshAfter(THREAD_REFRESH_MS, pages))).toEqual([10_000, 10_000, 20_000, 60_000, 60_000]);
  });
});
