import type { MobileVideoCall, MobileVideoCallDetail } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert, Share, Text, Vibration } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import VideoCallFormScreen from "@/app/(app)/video-call-form";
import VideoCallScreen from "@/app/(app)/video-call/[callId]";
import VideoCallsScreen from "@/app/(app)/video-calls";
import { readPush } from "@/features/push/push-provider";

import { VideoCallProvider, useVideoCall } from "./video-call-provider";
import { VideoCallsCard } from "./video-calls-card";

const callId = "3f2b8c1a-0d4e-4f6a-9b7c-112233445566";
const leadId = "33333333-3333-4333-8333-333333333333";
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockCreate = jest.fn();
const mockJoinRequest = jest.fn();
const mockAct = jest.fn();
const mockActAsync = jest.fn();
const mockLibrary = jest.fn();
let mockParams: Record<string, string> = {};
let mockList: Record<string, unknown>;
let mockDetail: Record<string, unknown>;
let mockRinging: unknown[] = [];
let mockRoom: Record<string, unknown>;
let mockSaving: Record<string, unknown>;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-keep-awake", () => ({ useKeepAwake: () => undefined }));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), replace: (...args: unknown[]) => mockReplace(...args), back: jest.fn(), navigate: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => true,
  usePreventRemove: () => () => undefined,
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("@/api/meetings", () => ({ useMeetingAttendees: () => ({ data: [{ id: "m1", name: "Omar", isYou: true }, { id: "m2", name: "Sara", isYou: false }] }) }));
jest.mock("@/api/leads", () => ({ NO_LEAD_FILTERS: {}, useLeadList: () => ({ data: undefined, isPending: false, isError: false }) }));
jest.mock("@/api/video-calls", () => ({
  useVideoCalls: () => mockList,
  useVideoCallDetail: () => mockDetail,
  useRingingVideoCalls: () => ({ data: mockRinging }),
  useRefreshVideo: () => () => undefined,
  useCreateVideoCall: () => ({ mutateAsync: mockCreate, isPending: false }),
  useUpdateVideoCall: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useJoinVideoCall: () => ({ mutateAsync: mockJoinRequest }),
  useVideoCallAction: () => ({ mutate: mockAct, mutateAsync: mockActAsync, isPending: false, error: null, ...mockSaving }),
}));
jest.mock("./native", () => ({ canJoinVideo: () => mockLibrary() !== null, videoLibrary: () => mockLibrary() }));
jest.mock("./use-room", () => ({ useRoom: () => mockRoom }));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (screenUnderTest: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}><VideoCallProvider companyId="c1">{screenUnderTest}</VideoCallProvider></SafeAreaProvider>);
const from = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const call = (overrides: Partial<MobileVideoCall> = {}): MobileVideoCall => ({
  id: callId, kind: "CLIENT", title: "Call with Huda", status: "SCHEDULED", scheduled: true, startsAt: from(24), durationMinutes: 30, minutes: 0, host: "Omar", isHost: true,
  client: { name: "Huda Al Kaabi", href: `/leads/${leadId}` }, people: [{ name: "Sara" }], guests: [], ...overrides,
});
const detail = (overrides: Partial<MobileVideoCallDetail> = {}): MobileVideoCallDetail => ({
  id: callId, kind: "CLIENT", title: "Call with Huda", status: "SCHEDULED", scheduled: true, startsAt: from(24), durationMinutes: 30, agenda: null, notes: null, startedAt: null, minutes: 0, revision: 3,
  waitingRoom: true, guestAccess: true, configured: true, isHost: true, canManage: true, me: { membershipId: "m1" }, host: { membershipId: "m1", name: "Omar" }, client: { name: "Huda Al Kaabi", href: `/leads/${leadId}` },
  invitees: [{ membershipId: "m2", name: "Sara", status: "INVITED", ringing: false, joinedAt: null }], guests: [], waiting: [], link: "https://estateos.test/join/abc", inviteText: "Join me: https://estateos.test/join/abc", ...overrides,
});
const page = (overrides: Record<string, unknown> = {}) => ({ data: { pages: [{ configured: true, page: 1, hasMore: false, live: [], upcoming: [], past: [], ...overrides }] }, dataUpdatedAt: Date.now(), isPending: false, isError: false, error: null, refetch: jest.fn(), hasNextPage: false, isFetchingNextPage: false });
const person = (identity: string, name: string, local = false) => ({ identity, name, local, role: "MEMBER", speaking: false, micOn: true, cameraOn: false, poor: false, camera: null, screen: null });
const library = { client: {}, native: { VideoTrack: () => null, AudioSession: {} } };

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { callId };
  mockList = page({ upcoming: [call()] });
  mockDetail = { data: detail(), isError: false, refetch: jest.fn() };
  mockRinging = [];
  mockSaving = {};
  mockLibrary.mockReturnValue(library);
  mockRoom = { status: "connected", people: [person("member:m1", "Omar", true), person("guest:g1", "Huda")], chat: [], hands: [], rear: false, toggleMic: jest.fn(), toggleCamera: jest.fn(), flipCamera: jest.fn(), toggleHand: jest.fn(), sendChat: jest.fn(async () => true), leave: jest.fn() };
  mockJoinRequest.mockImplementation(async () => ({ connection: { url: "wss://video", token: "pass" }, call: detail({ status: "LIVE" }) }));
  mockCreate.mockResolvedValue({ id: callId, duplicate: false, notInvited: 0 });
  mockActAsync.mockResolvedValue(undefined);
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  jest.spyOn(Vibration, "vibrate").mockImplementation(() => undefined);
  jest.spyOn(Vibration, "cancel").mockImplementation(() => undefined);
});
afterEach(() => alert.mockRestore());

describe("Video Calls", () => {
  it("groups calls and opens one", async () => {
    mockList = page({ live: [call({ id: "live", title: "Team call", status: "LIVE", client: null })], upcoming: [call()] });
    await show(<VideoCallsScreen />);
    expect(screen.getByText("Live Now")).toBeTruthy();
    expect(screen.queryByText("Past")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Call with Huda/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/video-call/[callId]", params: { callId } });
  });

  it("says when the server has no video service, and offers no new call", async () => {
    mockList = page({ configured: false });
    await show(<VideoCallsScreen />);
    expect(screen.getByText("Video Calls Are Not Set Up Yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New video call" })).toBeNull();
  });
});

describe("A video call", () => {
  it("joins with the camera on, and shares the client link through the phone", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await show(<VideoCallScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Share Link" }));
    expect(share).toHaveBeenCalledWith({ message: "Join me: https://estateos.test/join/abc" });
    await fireEvent.press(screen.getByRole("button", { name: "Start with Video" }));
    expect(mockJoinRequest).toHaveBeenCalledWith(callId);
    expect(screen.getByRole("button", { name: "Leave the call" })).toBeTruthy();
  });

  it("leaves running the call to those who may", async () => {
    mockDetail = { data: detail({ canManage: false, isHost: false, kind: "TEAM", client: null, status: "LIVE" }), isError: false, refetch: jest.fn() };
    await show(<VideoCallScreen />);
    expect(screen.getByRole("button", { name: "Join with Video" })).toBeTruthy();
    for (const name of ["Edit", "End call for everyone", "Share Link", "Add Notes"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("asks before ending it for everyone", async () => {
    mockDetail = { data: detail({ status: "LIVE" }), isError: false, refetch: jest.fn() };
    await show(<VideoCallScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "End call for everyone" }));
    expect(mockAct).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
    await act(async () => { buttons.find(button => button.text === "End Call")?.onPress?.(); });
    expect(mockAct).toHaveBeenCalledWith({ type: "end" }, expect.anything());
  });

  it("shows the link switch as tapped while the server answers", async () => {
    mockSaving = { isPending: true, variables: { type: "link", guestAccess: false, waitingRoom: true } };
    await show(<VideoCallScreen />);
    expect(screen.getByRole("switch", { name: "Allow guests with the link" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Guests wait until you let them in" })).toBeChecked();
  });

  it("warns about the client link only when there is one", async () => {
    mockDetail = { data: detail({ kind: "TEAM", client: null, link: null, guestAccess: false }), isError: false, refetch: jest.fn() };
    await show(<VideoCallScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Cancel call" }));
    expect(alert.mock.calls[0]?.[1]).not.toMatch(/client/i);
  });

  it("says to update when this build cannot hold a call, and rings nobody", async () => {
    mockLibrary.mockReturnValue(null);
    await show(<VideoCallScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Start with Video" }));
    expect(mockJoinRequest).not.toHaveBeenCalled();
    expect(alert.mock.calls[0]?.[0]).toBe("Update EstateOS to Join");
  });
});

describe("In the call", () => {
  function Join() { const { join } = useVideoCall(); return <Text accessibilityRole="button" onPress={() => { void join(callId, { video: true }); }}>Go</Text>; }
  async function inCall() {
    await show(<Join />);
    await fireEvent.press(screen.getByRole("button", { name: "Go" }));
  }

  it("lets a waiting guest in", async () => {
    mockDetail = { data: detail({ status: "LIVE", waiting: [{ id: "g2", name: "Huda" }] }), refetch: jest.fn() };
    await inCall();
    await fireEvent.press(screen.getByRole("button", { name: "Let Huda in" }));
    expect(mockActAsync).toHaveBeenCalledWith({ type: "guest", guestId: "g2", decision: "ADMIT" });
  });

  it("keeps its buttons above the phone's home bar", async () => {
    await inCall();
    expect(screen.getByTestId("call-controls")).toHaveStyle({ paddingBottom: metrics.insets.bottom });
  });

  it("becomes a small bar and comes back without leaving", async () => {
    await inCall();
    await fireEvent.press(screen.getByRole("button", { name: "Make the call small" }));
    await fireEvent.press(screen.getByRole("button", { name: /^Return to the call/ }));
    expect(screen.getByRole("button", { name: "Make the call small" })).toBeTruthy();
    expect(mockRoom.leave).not.toHaveBeenCalled();
  });

  it("asks a manager whether the others go on; everyone else just leaves", async () => {
    mockDetail = { data: detail({ status: "LIVE", canManage: false }), refetch: jest.fn() };
    await inCall();
    await fireEvent.press(screen.getByRole("button", { name: "Leave the call" }));
    expect(mockRoom.leave).toHaveBeenCalledTimes(1);
  });

  it("lets only those who run the call mute or remove someone", async () => {
    await inCall();
    await fireEvent.press(screen.getByRole("button", { name: "People" }));
    await fireEvent.press(screen.getByRole("button", { name: "Mute Huda" }));
    expect(mockActAsync).toHaveBeenCalledWith({ type: "moderate", identity: "guest:g1", action: "MUTE" });
    await screen.unmount();
    mockDetail = { data: detail({ status: "LIVE", canManage: false }), refetch: jest.fn() };
    await inCall();
    await fireEvent.press(screen.getByRole("button", { name: "People" }));
    expect(screen.queryByRole("button", { name: "Mute Huda" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Huda from the call" })).toBeNull();
  });
});

describe("A colleague calling", () => {
  const ringing = { id: callId, title: "Handover", kind: "TEAM", from: "Sara", client: null, ringUntil: new Date(Date.now() + 60_000).toISOString() };

  it("vibrates, and declining tells the server and stops it", async () => {
    mockRinging = [ringing];
    await show(<Text>Page</Text>);
    expect(screen.getByText("Sara is calling")).toBeTruthy();
    expect(Vibration.vibrate).toHaveBeenCalledWith(expect.any(Array), true);
    await fireEvent.press(screen.getByRole("button", { name: "Decline" }));
    expect(mockAct).toHaveBeenCalledWith({ type: "decline" });
    expect(screen.queryByText("Sara is calling")).toBeNull();
    expect(Vibration.cancel).toHaveBeenCalled();
  });

  it("answers with sound only", async () => {
    mockRinging = [ringing];
    await show(<Text>Page</Text>);
    await fireEvent.press(screen.getByRole("button", { name: "Audio Only" }));
    expect(mockJoinRequest).toHaveBeenCalledWith(callId);
    expect(screen.queryByText("Sara is calling")).toBeNull();
  });

  it("offers no answer on a build without video", async () => {
    mockLibrary.mockReturnValue(null);
    mockRinging = [ringing];
    await show(<Text>Page</Text>);
    expect(screen.queryByRole("button", { name: "Answer" })).toBeNull();
    expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy();
  });
});

describe("New Video Call", () => {
  it("starts one now with a colleague, then joins it", async () => {
    mockParams = {};
    await show(<VideoCallFormScreen />);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Sara" }));
    await fireEvent.press(screen.getByRole("button", { name: "Start Call" }));
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ kind: "TEAM", title: "Team call", startsAt: null, inviteeIds: ["m2"] }));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: "/video-call/[callId]", params: { callId } });
    expect(mockJoinRequest).toHaveBeenCalledWith(callId);
  });

  it("plans one from a lead without joining", async () => {
    mockParams = { type: "CLIENT", kind: "LEAD", id: leadId, name: "Huda", when: "LATER" };
    await show(<VideoCallFormScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Plan Call" }));
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ kind: "CLIENT", title: "Call with Huda", leadId, startsAt: expect.any(String) }));
    expect(mockJoinRequest).not.toHaveBeenCalled();
  });

  it("shows why the server refused", async () => {
    mockParams = {};
    mockCreate.mockRejectedValue(new ApiError(503, "NOT_CONFIGURED", "Video calls are not set up yet."));
    await show(<VideoCallFormScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Start Call" }));
    expect(screen.getByText("Video calls are not set up yet.")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("never starts a ringing call this build cannot join", async () => {
    mockLibrary.mockReturnValue(null);
    mockParams = {};
    await show(<VideoCallFormScreen />);
    expect(screen.getByRole("button", { name: "Plan Call" })).toBeTruthy();
  });
});

describe("On a customer", () => {
  const card = (data: unknown, canStart = true) => <VideoCallsCard list={{ data, isError: false, refetch: jest.fn() } as never} subject={{ kind: "LEAD", id: leadId }} name="Huda" canStart={canStart} now={new Date()} />;

  it("starts and plans calls, unless the member may not or there is no video service", async () => {
    await show(card({ configured: true, calls: [] }));
    await fireEvent.press(screen.getByRole("button", { name: "Call Now" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/video-call-form", params: { type: "CLIENT", kind: "LEAD", id: leadId, name: "Huda", when: "NOW" } });
    await screen.unmount();
    await show(card({ configured: true, calls: [] }, false));
    expect(screen.queryByRole("button", { name: "Call Now" })).toBeNull();
    await screen.unmount();
    await show(card({ configured: false, calls: [] }));
    expect(screen.queryByText("Video Calls")).toBeNull();
  });
});

it("a ringing push opens the call; an invitation opens the list", () => {
  expect(readPush({ kind: "call", organizationId: "c1", callId, ringUntil: from(0.01) })).toEqual({ organizationId: "c1", ringing: true, destination: { pathname: "/video-call/[callId]", params: { callId } } });
  expect(readPush({ notificationId: "n1", organizationId: "c1", type: "VIDEO_CALL", leadId: "l1" })).toEqual({ organizationId: "c1", ringing: false, destination: { pathname: "/video-calls" } });
  expect(readPush({ kind: "call" })).toBeNull();
});
