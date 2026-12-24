import type { MobileMeeting, MobileMeetingDetail } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert, Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import MeetingFormScreen from "@/app/(app)/meeting-form";
import MeetingHeldScreen from "@/app/(app)/meeting-held";
import MeetingScreen from "@/app/(app)/meeting/[meetingId]";
import MeetingsScreen from "@/app/(app)/meetings";

import { meetingState, startChoices } from "./meeting-model";
import { MeetingsCard } from "./meetings-card";

const meetingId = "66666666-6666-4666-8666-666666666666";
const leadId = "33333333-3333-4333-8333-333333333333";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockStatus = jest.fn();
const mockSummarize = jest.fn();
const mockDecide = jest.fn();
let mockParams: Record<string, string> = {};
let mockRanges: unknown[] = [];
let mockMenu: { actions: { label: string; onPress: () => void }[] } | null = null;
let mockList: Record<string, unknown>;
let mockMeeting: Record<string, unknown>;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  usePreventRemove: () => () => undefined,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("@/components/ui/action-sheet", () => ({ useActionSheet: () => ({ show: (request: typeof mockMenu) => { mockMenu = request; }, sheet: null }) }));
jest.mock("@/api/meetings", () => ({
  useMeetings: (_company: string, range: string, subject: unknown) => { mockRanges.push([range, subject]); return mockList; },
  useMeeting: () => mockMeeting,
  useMeetingAttendees: () => ({ data: [{ id: "m1", name: "Omar", isYou: true }, { id: "m2", name: "Sara", isYou: false }] }),
  useCreateMeeting: () => ({ mutateAsync: mockCreate, isPending: false }),
  useUpdateMeeting: () => ({ mutateAsync: mockUpdate, isPending: false }),
  useMeetingStatus: () => ({ mutate: mockStatus, isPending: false }),
  useSummarizeMeeting: () => ({ mutate: mockSummarize, isPending: false, error: null }),
  useDecideSuggestion: () => ({ mutate: mockDecide, isPending: false }),
}));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (screenUnderTest: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{screenUnderTest}</SafeAreaProvider>);
const HOUR = 3_600_000;
const from = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

const meeting = (overrides: Partial<MobileMeeting> = {}): MobileMeeting => ({
  id: meetingId, title: "Consultation", provider: "GOOGLE_MEET", status: "SCHEDULED", startsAt: from(24), endsAt: from(24.5),
  lead: { id: leadId, fullName: "Huda Al Kaabi" }, contact: null, organizerMembership: { userProfile: { displayName: "Omar" } }, ...overrides,
});
const detail = (overrides: Partial<MobileMeetingDetail> = {}): MobileMeetingDetail => ({
  ...meeting(), meetingUrl: "https://meet.google.com/abc", location: null, agenda: null, notes: null, revision: 5, organizerMembershipId: "m1",
  attendees: [{ membershipId: "gone", membership: { userProfile: { displayName: "Former Colleague" } } }], attendeeOptions: [{ id: "m1", name: "Omar", isYou: true }, { id: "m2", name: "Sara", isYou: false }],
  canEdit: true, aiAnalysisEnabled: true, canSummarize: false, summary: null, summarizedAt: null, summarizedBy: null, decisions: {}, ...overrides,
});
const list = (meetings: MobileMeeting[]) => ({ data: { pages: [{ meetings, hasMore: false, page: 1 }] }, isPending: false, isError: false, error: null, refetch: jest.fn(), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn() });

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { meetingId }; mockRanges = []; mockMenu = null;
  mockList = list([meeting()]);
  mockMeeting = { data: detail(), isError: false, refetch: jest.fn() };
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => alert.mockRestore());

describe("Meeting model", () => {
  const now = new Date("2026-12-24T08:00:00.000Z");

  it("keeps an unusual start among the choices, so opening the form does not move the meeting", () => {
    const choices = startChoices("2027-03-01T18:10:00.000Z", now); // 10:10 PM in Dubai, 67 days away
    expect(choices.days.find(day => day.offset === choices.day)?.label).toBe("Mon 1 Mar 2027");
    expect(choices.times.find(time => time.minutes === choices.minutes)?.label).toBe("10:10 PM");
  });

  it("says when nobody has recorded how a past meeting went", () => {
    expect(meetingState({ status: "SCHEDULED", endsAt: "2026-12-24T07:00:00.000Z" }, now)).toBe("No outcome yet");
    expect(meetingState({ status: "SCHEDULED", endsAt: "2026-12-24T09:00:00.000Z" }, now)).toBeNull();
    expect(meetingState({ status: "COMPLETED", endsAt: "2026-12-24T09:00:00.000Z" }, now)).toBe("Held");
  });
});

describe("Meetings", () => {
  beforeEach(() => { mockParams = {}; });

  it("opens on what is coming, changes the range and opens a meeting", async () => {
    await show(<MeetingsScreen />);
    expect(mockRanges.at(-1)).toEqual(["UPCOMING", null]);
    await fireEvent.press(screen.getByRole("tab", { name: "Past" }));
    expect(mockRanges.at(-1)).toEqual(["PAST", null]);
    await fireEvent.press(screen.getByRole("button", { name: /^Consultation, Tomorrow, .*Huda Al Kaabi · Google Meet/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/meeting/[meetingId]", params: { meetingId } });
  });

  it("explains an empty list", async () => {
    mockList = list([]);
    await show(<MeetingsScreen />);
    expect(screen.getByText("No Upcoming Meetings")).toBeOnTheScreen();
  });
});

describe("Meetings card", () => {
  const card = (canSchedule: boolean) => <MeetingsCard list={mockList as never} subject={{ kind: "LEAD", id: leadId }} name="Huda" canSchedule={canSchedule} now={new Date()} />;

  it("schedules with the customer filled in, and not on an archived lead", async () => {
    await show(card(true));
    await fireEvent.press(screen.getByRole("button", { name: "Schedule Meeting" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/meeting-form", params: { kind: "LEAD", id: leadId, name: "Huda" } });
    await show(card(false));
    expect(screen.queryByRole("button", { name: "Schedule Meeting" })).toBeNull();
  });
});

describe("Schedule meeting", () => {
  beforeEach(() => { mockParams = { kind: "LEAD", id: leadId, name: "Huda" }; });

  it("asks for the link of a video meeting before sending anything", async () => {
    await show(<MeetingFormScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Schedule Meeting" }));
    expect(screen.getByText("Add the meeting link from the provider.")).toBeOnTheScreen();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("schedules a visit with a colleague, and sends the same request ID again after a lost answer", async () => {
    mockCreate.mockRejectedValueOnce(new ApiError(0, "OFFLINE", "You are offline.")).mockResolvedValueOnce({ id: meetingId, duplicate: false });
    await show(<MeetingFormScreen />);
    expect(screen.queryByRole("switch", { name: "Omar" })).toBeNull(); // the member scheduling it
    await fireEvent.press(screen.getByRole("radio", { name: "In person" }));
    await fireEvent.changeText(screen.getByLabelText("Location (optional)"), "Marina office");
    await fireEvent.press(screen.getByRole("radio", { name: "1 hour" }));
    await fireEvent.press(screen.getByRole("switch", { name: "Sara" }));
    await act(async () => { await fireEvent.press(screen.getByRole("button", { name: "Schedule Meeting" })); });
    expect(screen.getByText("You are offline.")).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
    await act(async () => { await fireEvent.press(screen.getByRole("button", { name: "Schedule Meeting" })); });
    const [first, second] = mockCreate.mock.calls.map(call => call[0]);
    expect(second.requestId).toBe(first.requestId);
    expect(second).toMatchObject({ leadId, attendeeIds: ["m2"], details: { provider: "IN_PERSON", location: "Marina office", meetingUrl: null } });
    expect(Date.parse(second.details.endsAt) - Date.parse(second.details.startsAt)).toBe(HOUR);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});

describe("Edit meeting", () => {
  it("keeps the notes and a colleague who left, on the version it opened with", async () => {
    mockMeeting = { ...mockMeeting, data: detail({ notes: "Bring the floor plan" }) };
    mockUpdate.mockResolvedValue({});
    await show(<MeetingFormScreen />);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.queryByRole("switch", { name: "Omar" })).toBeNull();
    expect(screen.getByRole("switch", { name: "Former Colleague" })).toBeChecked();
    await fireEvent.changeText(screen.getByLabelText("Title"), "Second consultation");
    await act(async () => { await fireEvent.press(screen.getByRole("button", { name: "Save" })); });
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({ expectedRevision: 5, notes: "Bring the floor plan", attendeeIds: ["gone"], details: { title: "Second consultation" } });
  });
});

describe("Meeting", () => {
  it("joins, and offers changes only to who may make them", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined as never);
    await show(<MeetingScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Join in Google Meet" }));
    expect(openURL).toHaveBeenCalledWith("https://meet.google.com/abc");
    openURL.mockRestore();
    expect(screen.getByRole("button", { name: "Mark as Held" })).toBeOnTheScreen();
    mockMeeting = { ...mockMeeting, data: detail({ canEdit: false }) };
    await show(<MeetingScreen />);
    for (const name of ["Edit", "Mark as Held", "Cancel meeting", "Customer did not attend"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("cancels only after the question is answered", async () => {
    await show(<MeetingScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Cancel meeting" }));
    expect(mockStatus).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons[1]!.onPress!());
    expect(mockStatus.mock.calls[0][0]).toEqual({ expectedRevision: 5, status: "CANCELLED" });
  });

  it("a finished meeting can no longer be joined or changed", async () => {
    mockMeeting = { ...mockMeeting, data: detail({ status: "CANCELLED" }) };
    await show(<MeetingScreen />);
    for (const name of ["Join in Google Meet", "Edit", "Mark as Held"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("asks Claude only when tapped, and a suggestion becomes a follow-up only when accepted", async () => {
    mockMeeting = { ...mockMeeting, data: detail({ status: "COMPLETED", notes: "Budget 2M", canSummarize: true }) };
    await show(<MeetingScreen />);
    expect(mockSummarize).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Summarize Notes" }));
    expect(mockSummarize).toHaveBeenCalledTimes(1);

    const point = { text: "Budget 2M", verified: true };
    mockMeeting = { ...mockMeeting, data: detail({ status: "COMPLETED", notes: "Budget 2M", summary: {
      reasonForCall: null, requirements: [], locations: [], budget: point, preferences: [], questions: [], agreements: [{ text: "Meets Sunday", verified: false }], nextSteps: [], limitations: "", unverifiedCount: 1,
      suggestions: [{ ...point, kind: "FOLLOW_UP", title: "Send options" }, { ...point, kind: "PROPOSAL_DRAFT", title: "Draft a proposal" }],
    }, decisions: { 1: { status: "DISMISSED" } } }) };
    await show(<MeetingScreen />);
    expect(screen.getByText("Meets Sunday (not found in the notes)")).toBeOnTheScreen();
    expect(screen.getByText("Dismissed")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Follow Up" }));
    expect(mockDecide).not.toHaveBeenCalled();
    await act(async () => mockMenu!.actions.at(-1)!.onPress());
    expect(mockDecide.mock.calls[0][0]).toMatchObject({ index: 0, action: "ACCEPT", followUpAt: expect.any(String) });
  });
});

describe("Mark as held", () => {
  it("saves the notes with the version it opened with", async () => {
    await show(<MeetingHeldScreen />);
    await fireEvent.changeText(screen.getByLabelText("What was discussed"), " Budget 2M ");
    await fireEvent.press(screen.getByRole("button", { name: "Mark as Held" }));
    expect(mockStatus.mock.calls[0][0]).toEqual({ expectedRevision: 5, status: "COMPLETED", notes: "Budget 2M" });
  });
});
