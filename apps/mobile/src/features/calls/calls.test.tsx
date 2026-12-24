import type { MobileCallHistory } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert, AppState, Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import LogCallScreen from "@/app/(app)/log-call";

import { CallReturn } from "./call-return";
import { callLength } from "./call-model";
import { CallsCard } from "./calls-card";
import { forgetPlacedCall, noteAppLeft, placeCall, takePlacedCall } from "./place-call";

const leadId = "33333333-3333-4333-8333-333333333333";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockLog = jest.fn();
const mockToast = jest.fn();
let mockParams: Record<string, string> = {};
let mockHistory: { data?: MobileCallHistory };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  usePreventRemove: () => () => undefined,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/calls", () => ({ useCallHistory: () => mockHistory, useLogCall: () => ({ mutate: mockLog, isPending: false }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));

const subject = { kind: "LEAD" as const, id: leadId };
const history = (overrides: Partial<MobileCallHistory> = {}): MobileCallHistory => ({
  subject: { name: "Huda Al Kaabi", archived: false },
  numbers: [{ choice: "PRIMARY", number: "+971 50 123 4567", doNotCall: false, noMarketing: false }],
  calls: [], total: 0, ...overrides,
});
const callee = { subject, name: "Huda Al Kaabi", phone: "+971501234567" };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const Sheet = () => <SafeAreaProvider initialMetrics={metrics}><LogCallScreen /></SafeAreaProvider>;

let clock: jest.SpyInstance;
let openURL: jest.SpyInstance;
let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  forgetPlacedCall();
  mockHistory = { data: history() };
  mockParams = { kind: "LEAD", id: leadId, name: "Huda Al Kaabi", phone: "+971501234567", startedAt: "2026-12-23T08:00:00.000Z" };
  clock = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
  openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined as never);
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => { clock.mockRestore(); openURL.mockRestore(); alert.mockRestore(); });

describe("Placing a call", () => {
  it("asks about the call once, only after the member really left and came back", () => {
    placeCall(callee);
    expect(openURL).toHaveBeenCalledWith("tel:+971501234567");
    expect(takePlacedCall(1_060_000)).toBeNull(); // iOS asking "Call?" does not put the app in the background
    noteAppLeft();
    expect(takePlacedCall(1_060_000)).toMatchObject({ subject, startedAt: 1_000_000 });
    expect(takePlacedCall(1_060_000)).toBeNull();
  });

  it("does not ask after a glance at the dialer, or hours later", () => {
    placeCall(callee); noteAppLeft();
    expect(takePlacedCall(1_002_000)).toBeNull();
    placeCall(callee); noteAppLeft();
    expect(takePlacedCall(1_000_000 + 5 * 3_600_000)).toBeNull();
  });

  it("only dials when there is nothing to log the call on, and nothing without a number", () => {
    placeCall({ ...callee, subject: null }); noteAppLeft();
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(takePlacedCall(1_060_000)).toBeNull();
    placeCall({ ...callee, phone: null });
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it("asks before calling someone on the do-not-call list", () => {
    placeCall({ ...callee, doNotCall: true });
    expect(openURL).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
    expect(buttons.map(button => button.text)).toEqual(["Cancel", "Call Anyway"]);
    buttons[1]!.onPress!();
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it("opens Log Call on the way back, with the customer and the start time", async () => {
    let change: (state: string) => void = () => undefined;
    const listen = jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => { change = listener as typeof change; return { remove: jest.fn() } as never; });
    await render(<CallReturn companyId="c1" />);
    placeCall(callee);
    await act(async () => { change("background"); clock.mockReturnValue(1_090_000); change("active"); });
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/log-call", params: { kind: "LEAD", id: leadId, name: "Huda Al Kaabi", phone: "+971501234567", startedAt: new Date(1_000_000).toISOString() } });
    listen.mockRestore();
  });
});

describe("Log Call", () => {
  it("needs to know what happened, then sends an answered call with its outcome", async () => {
    await render(<Sheet />);
    expect(screen.getByRole("button", { name: "Log Call" })).toBeDisabled();
    expect(screen.queryByRole("radio", { name: "Interested" })).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Answered" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Interested" }));
    await fireEvent.changeText(screen.getByLabelText("Length in minutes (optional)"), "4");
    await fireEvent.changeText(screen.getByLabelText("Notes"), "Wants a viewing");
    await fireEvent.press(screen.getByRole("radio", { name: "Tomorrow" }));
    await fireEvent.press(screen.getByRole("button", { name: "Log Call" }));
    expect(mockLog.mock.calls[0]![0]).toMatchObject({
      leadId, callStatus: "COMPLETED", outcome: "INTERESTED", durationSeconds: 240, notes: "Wants a viewing", startedAt: "2026-12-23T08:00:00.000Z",
      direction: "OUTBOUND", callType: "FOLLOW_UP", number: "PRIMARY", followUpRequired: true,
    });
    expect(mockLog.mock.calls[0]![0].requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("drops the outcome when the call turns out not to have been answered", async () => {
    await render(<Sheet />);
    await fireEvent.press(screen.getByRole("radio", { name: "Answered" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Asked not to be called" }));
    expect(screen.getByText("This adds the number to your company's do-not-call list.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("radio", { name: "No answer" }));
    await fireEvent.press(screen.getByRole("button", { name: "Log Call" }));
    expect(mockLog.mock.calls[0]![0]).toMatchObject({ callStatus: "NO_ANSWER", outcome: null, durationSeconds: 0 });
  });

  it("refuses a length that is not whole minutes", async () => {
    await render(<Sheet />);
    await fireEvent.press(screen.getByRole("radio", { name: "Answered" }));
    await fireEvent.changeText(screen.getByLabelText("Length in minutes (optional)"), "2.5");
    await fireEvent.press(screen.getByRole("button", { name: "Log Call" }));
    expect(mockLog).not.toHaveBeenCalled();
    expect(screen.getByText("Enter whole minutes, up to 240.")).toBeOnTheScreen();
  });

  it("closes when saved and passes on the company's calling rules it breaks", async () => {
    await render(<Sheet />);
    await fireEvent.press(screen.getByRole("radio", { name: "Busy" }));
    await fireEvent.press(screen.getByRole("button", { name: "Log Call" }));
    await act(async () => mockLog.mock.calls[0]![1].onSuccess({ duplicate: false, issues: [{ code: "X", message: "Outside calling hours." }], followUp: { scheduled: false, error: null } }));
    expect(mockBack).toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith("Call logged");
    expect(alert).toHaveBeenCalledWith("Call logged, but check this", "Outside calling hours.");
  });

  it("stays open with the server's words when it is refused, and keeps the same request ID", async () => {
    await render(<Sheet />);
    await fireEvent.press(screen.getByRole("radio", { name: "Busy" }));
    await fireEvent.press(screen.getByRole("button", { name: "Log Call" }));
    await act(async () => mockLog.mock.calls[0]![1].onError(new ApiError(404, "NOT_FOUND", "This lead was not found.")));
    expect(screen.getByText("This lead was not found.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Log Call" }));
    expect(mockLog.mock.calls[1]![0].requestId).toBe(mockLog.mock.calls[0]![0].requestId);
  });

  it("logs a contact's call without a follow-up, and asks when it took place", async () => {
    mockParams = { kind: "CONTACT", id: leadId, name: "Huda Al Kaabi" };
    await render(<Sheet />);
    expect(screen.queryByText("Follow Up")).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Incoming" }));
    await fireEvent.press(screen.getByRole("radio", { name: "1 hour ago" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Answered" }));
    await fireEvent.press(screen.getByRole("button", { name: "Log Call" }));
    expect(mockLog.mock.calls[0]![0]).toMatchObject({ contactId: leadId, direction: "INBOUND", callType: "INBOUND_ENQUIRY", followUpAt: null });
  });
});

describe("Calls card", () => {
  const now = new Date("2026-12-23T09:00:00.000Z");
  it("shows the latest calls, a warning, and opens Log Call", async () => {
    const call = { id: "1", direction: "OUTBOUND" as const, callStatus: "COMPLETED" as const, outcome: "INTERESTED" as const, startedAt: "2026-12-23T08:00:00.000Z", durationSeconds: 240, notes: "Wants a viewing", followUpRequired: false, followUp: null, agent: "Aisha", answered: true };
    const calls = [call, { ...call, id: "2", callStatus: "NO_ANSWER" as const, outcome: null, answered: false, durationSeconds: 0, notes: null }];
    await render(<CallsCard history={history({ calls, total: 2, numbers: [{ choice: "PRIMARY", number: "+971 50 123 4567", doNotCall: true, noMarketing: false }] })} subject={subject} phone="+971501234567" now={now} />);
    expect(screen.getByText("On your company's do-not-call list")).toBeOnTheScreen();
    expect(screen.getByText("Interested")).toBeOnTheScreen();
    expect(screen.getByText(/^Outgoing · 4 min · .* · Aisha$/)).toBeOnTheScreen();
    expect(screen.getByText("No answer")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Log a Call" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/log-call", params: { kind: "LEAD", id: leadId, name: "Huda Al Kaabi", phone: "+971501234567" } });
  });

  it("offers nothing on an archived lead, and stays away until it has loaded", async () => {
    const { rerender } = await render(<CallsCard history={undefined} subject={subject} phone={null} now={now} />);
    expect(screen.queryByText("Calls")).toBeNull();
    await rerender(<CallsCard history={history({ subject: { name: "Huda", archived: true } })} subject={subject} phone={null} now={now} />);
    expect(screen.queryByRole("button", { name: "Log a Call" })).toBeNull();
    expect(callLength(0)).toBeNull();
    expect(callLength(30)).toBe("under a minute");
  });
});
