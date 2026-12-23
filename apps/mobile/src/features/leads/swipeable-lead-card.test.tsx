import type { MobileLeadSummary } from "@estateos/shared/mobile";

import { leadQuickActions, leadSwipeActions } from "./swipeable-lead-card";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));

const lead = (overrides: Partial<MobileLeadSummary> = {}): MobileLeadSummary => ({
  id: "44444444-4444-4444-8444-444444444444", name: "Karim Mansour", phone: "+447700900050", email: null, status: "QUALIFIED", stage: "Qualified",
  priority: "NORMAL", assignee: null, interest: null, budget: null, location: null, channel: null, campaign: null, followUpAt: null,
  createdAt: "2026-12-16T06:00:00.000Z", archived: false, contactId: null, topBudget: null, ...overrides,
});

describe("Lead card swipes", () => {
  it("offers call and WhatsApp for a number, and stage and follow-up for an open lead", () => {
    const { contact, work } = leadSwipeActions(lead());
    expect(contact.map(action => action.name)).toEqual(["call", "whatsapp"]);
    expect(work.map(action => action.name)).toEqual(["stage", "followUp"]);
    work[1]!.run();
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead-follow-up", params: { leadId: lead().id } });
  });

  it("offers no contact actions without a number, and no work actions on an archived lead", () => {
    expect(leadSwipeActions(lead({ phone: null })).contact).toEqual([]);
    expect(leadSwipeActions(lead({ archived: true })).work).toEqual([]);
  });
});

describe("Lead Quick Look", () => {
  it("opens the lead first, then the swipe actions and Add Note", () => {
    const open = jest.fn();
    const actions = leadQuickActions(lead(), open);
    expect(actions.map(action => action.label)).toEqual(["Open Lead", "Call", "WhatsApp", "Change Stage", "Schedule Follow-up", "Add Note", "Ask AI"]);
    actions[0]!.onPress();
    expect(open).toHaveBeenCalledWith(lead().id);
    actions[5]!.onPress();
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead-note", params: { leadId: lead().id } });
  });

  it("offers only Open Lead for an archived lead without a number", () => {
    expect(leadQuickActions(lead({ archived: true, phone: null }), jest.fn()).map(action => action.label)).toEqual(["Open Lead", "Ask AI"]);
  });
});
