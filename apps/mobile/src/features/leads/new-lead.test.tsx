import { leadFormRequest, type MobileLeadForm } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import NewLeadScreen from "@/app/(app)/new-lead";

import { budgetRanges, defaultReminder, joinPhone, newLeadValues, reminderDateLabel, reminderDays, reminderIso, splitName, type NewLeadState } from "./new-lead-model";

const mockSave = jest.fn();
const mockBack = jest.fn();
const mockPush = jest.fn();
let mockForm: { data?: MobileLeadForm; isError: boolean; error: unknown; refetch: jest.Mock };
let mockParams: { fromConversationId?: string } = {};

jest.mock("@/auth/session", () => ({}));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
let mockScreenOptions: { gestureEnabled?: boolean }[] = [];
jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  router: { back: () => mockBack(), push: (...args: unknown[]) => mockPush(...args) },
  useLocalSearchParams: () => mockParams,
  usePreventRemove: () => () => undefined,
  Stack: { Screen: (props: { options?: { gestureEnabled?: boolean } }) => { mockScreenOptions.push(props.options ?? {}); return null; } },
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/api/leads", () => ({ useLeadForm: () => mockForm, useSaveLead: () => ({ mutate: mockSave, isPending: false, isSuccess: false }) }));

const now = new Date("2026-12-15T06:00:00.000Z"); // 10 AM on 15 December in Dubai
const form: MobileLeadForm = {
  companyId: "c1", membershipId: "11111111-1111-4111-8111-111111111111", role: "OWNER", canManageAssignments: true,
  sources: [{ id: "22222222-2222-4222-8222-222222222222", name: "Manual", sourceType: "MANUAL" }], branches: [],
  assignees: [{ id: "33333333-3333-4333-8333-333333333333", name: "Bany Cart" }], campaigns: [], fromConversation: null, lead: null,
};
const state = (overrides: Partial<NewLeadState> = {}): NewLeadState => ({
  first: "Huda", last: "Al Kaabi", code: "+971", mobile: "050 123 4567", email: "huda@example.net", transaction: "BUY", propertyType: "Townhouse",
  budget: budgetRanges("BUY")[2]!, area: "Yas Island", assignee: "33333333-3333-4333-8333-333333333333", followUp: true, remind: defaultReminder(now), ...overrides,
});

describe("New Lead model", () => {
  // The web's schema checks the reminder is in the future, so the clock is fixed to the test's "now".
  beforeEach(() => { jest.useFakeTimers({ now }); });
  afterEach(() => { jest.useRealTimers(); });

  it("defaults the reminder to tomorrow at 10 AM in Dubai, as in the design", () => {
    const remind = defaultReminder(now);
    expect(reminderDateLabel(remind.day)).toBe("16 Dec 2026");
    expect(reminderIso(remind.day, remind.hour)).toBe("2026-12-16T06:00:00.000Z");
    expect(reminderDays(now).slice(0, 3).map(day => day.label)).toEqual(["Today", "Tomorrow", "Thu 17 Dec"]);
  });

  it("joins names and numbers the way the web form expects", () => {
    expect(splitName("Huda Al Kaabi")).toEqual({ first: "Huda", last: "Al Kaabi" });
    expect(splitName(null)).toEqual({ first: "", last: "" });
    expect(joinPhone("+971", "050 123 4567")).toBe("+971 50 123 4567");
    expect(joinPhone("+971", "+44 7700 900047")).toBe("+44 7700 900047");
    expect(joinPhone("+971", " ")).toBe("");
  });

  it("builds the web's create request from the sheet", () => {
    const request = leadFormRequest(newLeadValues(form, state()), form);
    expect(request).toMatchObject({ ok: true, method: "POST", path: "/api/leads" });
    if (!request.ok) return;
    expect(request.body).toMatchObject({
      fullName: "Huda Al Kaabi", phone: "+971 50 123 4567", email: "huda@example.net", transactionType: "BUY", propertyType: "Townhouse",
      budgetMin: 2_000_000, budgetMax: 3_000_000, preferredLocation: "Yas Island", assignedMembershipId: "33333333-3333-4333-8333-333333333333",
      sourceId: "22222222-2222-4222-8222-222222222222", initialFollowUpAt: "2026-12-16T06:00:00.000Z",
    });
    const noFollowUp = leadFormRequest(newLeadValues(form, state({ followUp: false, budget: null })), form);
    expect(noFollowUp.ok && noFollowUp.body).toMatchObject({ initialFollowUpAt: null, budgetMin: null, budgetMax: null });
  });

  it("saves an agent's lead as their own, whatever the sheet says", () => {
    const agent = { ...form, role: "AGENT" as const, canManageAssignments: false };
    const request = leadFormRequest(newLeadValues(agent, state({ assignee: "33333333-3333-4333-8333-333333333333" })), agent);
    expect(request.ok && request.body.assignedMembershipId).toBe(agent.membershipId);
  });
});

describe("New Lead sheet", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderSheet = () => render(<SafeAreaProvider initialMetrics={metrics}><NewLeadScreen /></SafeAreaProvider>);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now });
    mockParams = {};
    mockForm = { data: form, isError: false, error: null, refetch: jest.fn() };
  });
  afterEach(() => { jest.useRealTimers(); });

  it("cannot be dragged away once something is typed, so the discard question always asks first", async () => {
    mockScreenOptions = [];
    await renderSheet();
    expect(mockScreenOptions.at(-1)?.gestureEnabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText("First name"), "Huda");
    expect(mockScreenOptions.at(-1)?.gestureEnabled).toBe(false);
  });

  it("adds the lead and opens it", async () => {
    await renderSheet();
    expect(screen.getByRole("button", { name: "Add Lead" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("First name"), "Huda");
    await fireEvent.changeText(screen.getByLabelText("Last name"), "Al Kaabi");
    await fireEvent.changeText(screen.getByLabelText("Mobile number"), "050 123 4567");
    await fireEvent.press(screen.getByRole("button", { name: "Add Lead" }));
    expect(mockSave.mock.calls[0]?.[0].body).toMatchObject({ fullName: "Huda Al Kaabi", phone: "+971 50 123 4567", initialFollowUpAt: "2026-12-16T06:00:00.000Z" });
    await act(async () => { mockSave.mock.calls[0]?.[1].onSuccess({ leadId: "44444444-4444-4444-8444-444444444444", notice: null, linkedConversation: false }); });
    expect(mockBack).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: "44444444-4444-4444-8444-444444444444" } });
  });

  it("explains what to fix instead of sending", async () => {
    await renderSheet();
    await fireEvent.changeText(screen.getByLabelText("First name"), "H");
    await fireEvent.changeText(screen.getByLabelText("Email"), "not-an-email");
    await fireEvent.press(screen.getByRole("button", { name: "Add Lead" }));
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/Enter a valid email address\./);
  });

  it("picks the budget from ranges, and hides the reminder when the switch is off", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await renderSheet();
    await fireEvent.press(screen.getByRole("button", { name: "Budget, Any" }));
    expect(sheet.mock.calls[0]?.[0].options).toContain("AED 2M – 3M");
    await act(async () => { sheet.mock.calls[0]?.[1](3); });
    expect(screen.getByRole("button", { name: "Budget, AED 2M – 3M" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Reminder date, 16 Dec 2026")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("switch", { name: "Schedule follow-up" }));
    expect(screen.queryByLabelText("Reminder date, 16 Dec 2026")).toBeNull();
  });

  it("switches between buying and renting, clearing a budget chosen for the other", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await renderSheet();
    expect(screen.getByRole("tab", { name: "Buy" })).toBeSelected();
    await fireEvent.press(screen.getByRole("button", { name: "Budget, Any" }));
    await act(async () => { sheet.mock.calls[0]?.[1](3); });
    await fireEvent.press(screen.getByRole("tab", { name: "Rent" }));
    expect(screen.getByRole("tab", { name: "Rent" })).toBeSelected();
    expect(screen.getByRole("button", { name: "Budget, Any" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("starts from the conversation's customer when created from the inbox", async () => {
    mockParams = { fromConversationId: "55555555-5555-4555-8555-555555555555" };
    mockForm = { data: { ...form, fromConversation: { id: "55555555-5555-4555-8555-555555555555", channel: "WHATSAPP", customerIdentity: "+447700900047", customerName: "Huda Al Kaabi", adHeadline: null } }, isError: false, error: null, refetch: jest.fn() };
    await renderSheet();
    expect(screen.getByLabelText("First name")).toHaveDisplayValue("Huda");
    expect(screen.getByLabelText("Last name")).toHaveDisplayValue("Al Kaabi");
    expect(screen.getByLabelText("Mobile number")).toHaveDisplayValue("+447700900047");
  });
});
