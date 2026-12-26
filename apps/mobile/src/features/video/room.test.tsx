import { roomMessage, ROOM_CHAT, ROOM_HAND, ROOM_REFRESH } from "@estateos/shared/video";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";

import type { VideoLibrary } from "./native";
import { callLength, deviceProblem, focusOf, leaveReason, soundOutputs, tileRows, tilesOf, type Person } from "./room-model";
import { useRoom } from "./use-room";

const mockAsk = jest.fn();
jest.mock("./permissions", () => ({ askForCall: (video: boolean) => mockAsk(video), askForCamera: async () => true, askForMicrophone: async () => true }));
jest.mock("@/lib/request-id", () => ({ requestId: () => "chat-1" }));

/* A stand-in for LiveKit: one room that remembers what it was asked and can be told what happens. */
const names = ["TrackPublished", "TrackUnpublished", "TrackSubscribed", "TrackUnsubscribed", "TrackMuted", "TrackUnmuted", "LocalTrackPublished", "LocalTrackUnpublished", "ParticipantNameChanged", "ParticipantMetadataChanged", "ConnectionQualityChanged", "ActiveSpeakersChanged", "ParticipantConnected", "ParticipantDisconnected", "Reconnecting", "SignalReconnecting", "Reconnected", "Disconnected", "DataReceived"];
const reasons = { CLIENT_INITIATED: 1, DUPLICATE_IDENTITY: 2, PARTICIPANT_REMOVED: 4, ROOM_DELETED: 5, ROOM_CLOSED: 10 };

function person(identity: string, role: string, local = false) {
  const me = {
    identity, name: identity, metadata: JSON.stringify({ role }), isLocal: local, isSpeaking: false, isMicrophoneEnabled: false, isCameraEnabled: false, connectionQuality: "excellent",
    getTrackPublication: () => undefined,
    setMicrophoneEnabled: jest.fn(async (on: boolean) => { me.isMicrophoneEnabled = on; }),
    setCameraEnabled: jest.fn(async (on: boolean) => { me.isCameraEnabled = on; }),
    publishData: jest.fn(async () => undefined),
  };
  return me;
}

function fakeLibrary(connect: () => Promise<void> = async () => undefined) {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  const audio = { configureAudio: jest.fn(async () => undefined), startAudioSession: jest.fn(async () => undefined), stopAudioSession: jest.fn(async () => undefined) };
  const room = {
    localParticipant: person("member:me", "HOST", true),
    remoteParticipants: new Map<string, ReturnType<typeof person>>(),
    on: (event: string, handler: (...args: unknown[]) => void) => { handlers.set(event, handler); },
    connect: jest.fn(connect),
    disconnect: jest.fn(async () => { handlers.get("Disconnected")?.(reasons.CLIENT_INITIATED); }),
  };
  const library = {
    client: { Room: function Room() { return room; }, RoomEvent: Object.fromEntries(names.map(name => [name, name])), DisconnectReason: reasons, ConnectionQuality: { Poor: "poor", Lost: "lost" }, Track: { Source: { Camera: "camera", ScreenShare: "screen_share" } } },
    native: { AudioSession: audio, AndroidAudioTypePresets: { communication: {} } },
  } as unknown as VideoLibrary;
  const emit = (event: string, ...args: unknown[]) => act(async () => { handlers.get(event)?.(...args); });
  return { library, room, audio, emit };
}

async function open(fake: ReturnType<typeof fakeLibrary>, video = true) {
  const onLeave = jest.fn(), onRefresh = jest.fn(), onProblem = jest.fn();
  const view = await renderHook(() => useRoom({ library: fake.library, connection: { url: "wss://video", token: "pass" }, video, onLeave, onRefresh, onProblem }));
  return { ...view, onLeave, onRefresh, onProblem };
}

beforeEach(() => { jest.clearAllMocks(); mockAsk.mockImplementation(async (video: boolean) => ({ microphone: true, camera: video })); });

describe("The room", () => {
  it("connects with the pass, then turns on the microphone and camera", async () => {
    const fake = fakeLibrary();
    const { result } = await open(fake);
    await waitFor(() => expect(result.current.people[0]?.cameraOn).toBe(true));
    expect(fake.room.connect).toHaveBeenCalledWith("wss://video", "pass");
    expect(result.current.status).toBe("connected");
    expect(result.current.people).toMatchObject([{ identity: "member:me", role: "HOST", local: true, micOn: true }]);
  });

  it("joins without the camera on audio only, and starts at the ear", async () => {
    const fake = fakeLibrary();
    const { result } = await open(fake, false);
    await waitFor(() => expect(result.current.people[0]?.micOn).toBe(true));
    expect(fake.room.localParticipant.setCameraEnabled).not.toHaveBeenCalled();
    expect(fake.audio.configureAudio).toHaveBeenCalledWith(expect.objectContaining({ ios: { defaultOutput: "earpiece" } }));
  });

  it("still joins when the microphone is refused, and says so", async () => {
    mockAsk.mockResolvedValue({ microphone: false, camera: true });
    const fake = fakeLibrary();
    const { result, onProblem, onLeave } = await open(fake);
    await waitFor(() => expect(result.current.people[0]?.cameraOn).toBe(true));
    expect(onProblem).toHaveBeenCalledWith("EstateOS may not use the microphone. Allow it in your phone's Settings.");
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("says when it could not connect", async () => {
    const { onLeave } = await open(fakeLibrary(async () => { throw new Error("no network"); }));
    await waitFor(() => expect(onLeave).toHaveBeenCalledWith("failed"));
  });

  it("shows chat and raised hands, tells newcomers about one's own hand, and reads the call again when asked", async () => {
    const fake = fakeLibrary();
    const { result, onRefresh } = await open(fake);
    await waitFor(() => expect(result.current.status).toBe("connected"));
    const guest = person("guest:g1", "GUEST");
    await act(async () => { result.current.toggleHand(); });
    fake.room.remoteParticipants.set(guest.identity, guest);
    await fake.emit("ParticipantConnected", guest);
    expect(fake.room.localParticipant.publishData).toHaveBeenLastCalledWith(roomMessage({ up: true }), { reliable: true, topic: ROOM_HAND, destinationIdentities: ["guest:g1"] });
    await fake.emit("DataReceived", roomMessage({ id: "1", text: "Hello" }), guest, 0, ROOM_CHAT);
    await fake.emit("DataReceived", roomMessage({ id: "1", text: "Hello" }), guest, 0, ROOM_CHAT);
    await fake.emit("DataReceived", roomMessage({ up: true }), guest, 0, ROOM_HAND);
    expect(result.current.chat).toHaveLength(1);
    expect(result.current.chat[0]).toMatchObject({ name: "guest:g1", role: "GUEST", text: "Hello", mine: false });
    expect(result.current.hands).toEqual(["member:me", "guest:g1"]);
    onRefresh.mockClear();
    await fake.emit("DataReceived", new Uint8Array(), undefined, 0, ROOM_REFRESH);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    fake.room.remoteParticipants.delete(guest.identity);
    await fake.emit("ParticipantDisconnected", guest);
    expect(result.current.hands).toEqual(["member:me"]);
  });

  it("keeps a message that could not be sent out of the chat", async () => {
    const fake = fakeLibrary();
    const { result, onProblem } = await open(fake);
    await waitFor(() => expect(result.current.status).toBe("connected"));
    fake.room.localParticipant.publishData.mockRejectedValueOnce(new Error("lost"));
    await act(async () => { expect(await result.current.sendChat("Hi")).toBe(false); });
    expect(onProblem).toHaveBeenCalledWith("Your message was not sent. Try again.");
    await act(async () => { expect(await result.current.sendChat("Hi")).toBe(true); });
    expect(result.current.chat).toMatchObject([{ id: "chat-1", mine: true, text: "Hi" }]);
  });

  it("turns the camera off while the app is in the background, and on again after", async () => {
    const listen = jest.mocked(AppState.addEventListener);
    const fake = fakeLibrary();
    const { result } = await open(fake);
    await waitFor(() => expect(result.current.people[0]?.cameraOn).toBe(true));
    const change = listen.mock.calls.at(-1)?.[1] as unknown as (state: string) => void;
    await act(async () => { change("background"); });
    expect(fake.room.localParticipant.setCameraEnabled).toHaveBeenLastCalledWith(false);
    await act(async () => { change("active"); });
    expect(fake.room.localParticipant.setCameraEnabled).toHaveBeenLastCalledWith(true);
  });

  it("closes the room and gives the sound back when the call goes", async () => {
    const fake = fakeLibrary();
    const { result, unmount, onLeave } = await open(fake);
    await waitFor(() => expect(result.current.status).toBe("connected"));
    await unmount();
    expect(fake.room.disconnect).toHaveBeenCalled();
    await waitFor(() => expect(fake.audio.stopAudioSession).toHaveBeenCalledTimes(1));
    expect(onLeave).not.toHaveBeenCalled();
  });
});

describe("What the call shows", () => {
  const one = (identity: string, extra: Partial<Person> = {}): Person => ({ identity, name: identity, role: "MEMBER", local: false, speaking: false, micOn: true, cameraOn: true, poor: false, camera: null, screen: null, ...extra });
  const screen = {} as NonNullable<Person["screen"]>;

  it("puts a colleague's shared screen first and large, unless someone else was chosen", () => {
    const tiles = tilesOf([one("me", { local: true }), one("omar", { screen })]);
    expect(tiles.map(tile => tile.key)).toEqual(["me:camera", "omar:screen", "omar:camera"]);
    expect(focusOf(tiles, null)?.key).toBe("omar:screen");
    expect(focusOf(tiles, "me:camera")?.key).toBe("me:camera");
    expect(focusOf(tiles, "gone:camera")?.key).toBe("omar:screen");
    expect(focusOf(tilesOf([one("me", { local: true })]), null)).toBeNull();
  });

  it("stacks two people and puts more in two columns", () => {
    const rows = (count: number) => tileRows(tilesOf(Array.from({ length: count }, (_, index) => one(String(index))))).map(row => row.length);
    expect([rows(1), rows(2), rows(5)]).toEqual([[1], [1, 1], [2, 2, 1]]);
  });

  it("counts the call, explains devices and names sound outputs", () => {
    const now = Date.parse("2026-12-25T10:00:00Z");
    expect([callLength("2026-12-25T09:55:53Z", now), callLength("2026-12-25T08:57:51Z", now), callLength(null, now)]).toEqual(["4:07", "1:02:09", null]);
    expect(deviceProblem(new Error("busy"), "camera")).toMatch(/could not start/);
    expect(soundOutputs(["bluetooth", "earpiece", "speaker", "unknown"]).map(output => output.label)).toEqual(["Speaker", "Phone", "Bluetooth"]);
  });

  it("tells leaving, ending and being removed apart", () => {
    const { client } = fakeLibrary().library;
    expect([1, 5, 10, 4, 2, undefined].map(reason => leaveReason(reason, client))).toEqual(["left", "ended", "ended", "removed", "elsewhere", "lost"]);
  });
});
