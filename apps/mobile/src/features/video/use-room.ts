import { readRoomMessage, ROOM_CHAT, ROOM_HAND, ROOM_REFRESH, roleFrom, roomMessage, type ChatLine, type LeaveReason } from "@estateos/shared/video";
import type { LocalVideoTrack, Room } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { requestId } from "@/lib/request-id";

import type { VideoLibrary } from "./native";
import { askForCall, askForCamera, askForMicrophone } from "./permissions";
import { describePerson, deviceProblem, leaveReason, type Person } from "./room-model";

export interface RoomInput {
  library: VideoLibrary;
  connection: { url: string; token: string };
  /** The camera on from the start ("Answer"), or sound only. */
  video: boolean;
  onLeave: (reason: LeaveReason) => void;
  /** Someone came, left or waits at the door: read the call again. */
  onRefresh: () => void;
  onProblem: (message: string) => void;
}

/** Rooms open now. Answering a call while in another opens the second before the first has closed, and the sound is the second one's then. */
let roomsOpen = 0;

const NOT_ALLOWED = Object.assign(new Error("not allowed"), { name: "NotAllowedError" });

/**
 * The phone's connection to one room: people, chat, raised hands and devices as plain React state, as
 * the website's use-room does it. The room opens once with what it was given and closes when the
 * component goes. The camera turns off while the app is not on screen (Android gives it to no app in
 * the background) and comes back with it.
 */
export function useRoom(input: RoomInput) {
  const [room, setRoom] = useState<Room | null>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "reconnecting">("connecting");
  const [people, setPeople] = useState<Person[]>([]);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [hands, setHands] = useState<readonly string[]>([]);
  const [rear, setRear] = useState(false);

  const start = useRef(input);
  const latest = useRef(input);
  const handUp = useRef(false);
  /** Camera changes run one after another, however fast someone taps. */
  const cameraQueue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { latest.current = input; });

  const { client } = input.library;
  const show = useCallback((from: Room) => setPeople([from.localParticipant, ...from.remoteParticipants.values()].map(person => describePerson(person, client))), [client]);

  useEffect(() => {
    const { library, connection, video } = start.current;
    const { Room: LiveKitRoom, RoomEvent } = library.client;
    const { AudioSession, AndroidAudioTypePresets } = library.native;
    let closed = false;
    roomsOpen += 1;
    const next = new LiveKitRoom({ adaptiveStream: { pixelDensity: "screen" }, dynacast: true, audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const leave = (reason: LeaveReason) => { if (!closed) { closed = true; latest.current.onLeave(reason); } };
    const refresh = () => { if (!closed) show(next); };
    const someoneMoved = () => { refresh(); if (!closed) latest.current.onRefresh(); };
    const sendHand = (to?: string[]) => { next.localParticipant.publishData(roomMessage({ up: handUp.current }), { reliable: true, topic: ROOM_HAND, destinationIdentities: to }).catch(() => undefined); };

    for (const event of [
      RoomEvent.TrackPublished, RoomEvent.TrackUnpublished, RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted,
      RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished, RoomEvent.ParticipantNameChanged, RoomEvent.ParticipantMetadataChanged,
      RoomEvent.ConnectionQualityChanged, RoomEvent.ActiveSpeakersChanged,
    ] as const) next.on(event, refresh);
    // Someone who just came does not know whose hands are up.
    next.on(RoomEvent.ParticipantConnected, person => { someoneMoved(); if (handUp.current) sendHand([person.identity]); });
    next.on(RoomEvent.ParticipantDisconnected, person => { someoneMoved(); setHands(list => list.filter(identity => identity !== person.identity)); });
    next.on(RoomEvent.Reconnecting, () => setStatus("reconnecting"));
    next.on(RoomEvent.SignalReconnecting, () => setStatus("reconnecting"));
    next.on(RoomEvent.Reconnected, () => { setStatus("connected"); refresh(); });
    next.on(RoomEvent.Disconnected, reason => leave(leaveReason(reason, library.client)));
    next.on(RoomEvent.DataReceived, (payload, person, _kind, topic) => {
      if (closed) return;
      if (topic === ROOM_REFRESH) { latest.current.onRefresh(); return; }
      const message = person ? readRoomMessage(topic, payload) : null;
      if (!person || !message) return;
      if (message.type === "hand") {
        setHands(list => [...list.filter(identity => identity !== person.identity), ...(message.up ? [person.identity] : [])]);
        return;
      }
      const line: ChatLine = { id: `${person.identity}:${message.id}`, from: person.identity, name: person.name || "Participant", role: roleFrom(person.metadata), text: message.text, mine: false, at: Date.now() };
      setChat(list => (list.some(item => item.id === line.id) ? list : [...list, line].slice(-500)));
    });

    void (async () => {
      const allowed = await askForCall(video).catch(() => ({ microphone: false, camera: false }));
      if (closed) return;
      try {
        // A call with video is held in front of the face: the speaker. Sound only starts at the ear.
        await AudioSession.configureAudio({
          android: { preferredOutputList: ["bluetooth", "headset", video ? "speaker" : "earpiece"], audioTypeOptions: AndroidAudioTypePresets.communication },
          ios: { defaultOutput: video ? "speaker" : "earpiece" },
        });
        await AudioSession.startAudioSession();
      } catch { /* the phone then chooses the output */ }
      if (closed) return;
      try { await next.connect(connection.url, connection.token); } catch { leave("failed"); return; }
      if (closed) { void next.disconnect(); return; }
      setRoom(next);
      setStatus("connected");
      refresh();
      const problem = (device: "microphone" | "camera") => (error: unknown) => { if (!closed) latest.current.onProblem(deviceProblem(error, device)); };
      // One at a time, so a missing camera never costs the person their microphone.
      await (allowed.microphone ? next.localParticipant.setMicrophoneEnabled(true) : Promise.reject(NOT_ALLOWED)).catch(problem("microphone"));
      if (video && !closed) await (allowed.camera ? next.localParticipant.setCameraEnabled(true, { facingMode: "user" }) : Promise.reject(NOT_ALLOWED)).catch(problem("camera"));
      refresh();
    })();

    return () => {
      closed = true;
      next.disconnect().catch(() => undefined).finally(() => {
        roomsOpen -= 1;
        if (!roomsOpen) AudioSession.stopAudioSession().catch(() => undefined);
      });
    };
  }, [show]);

  /** Runs a camera change after the one before it. */
  const inTurn = useCallback((change: () => Promise<unknown>) => {
    const run = cameraQueue.current.then(change).catch((error: unknown) => latest.current.onProblem(deviceProblem(error, "camera")));
    cameraQueue.current = run;
    return run;
  }, []);

  useEffect(() => {
    if (!room) return;
    let paused = false;
    const subscription = AppState.addEventListener("change", next => {
      if (next === "background" && !paused && room.localParticipant.isCameraEnabled) {
        paused = true;
        void inTurn(() => room.localParticipant.setCameraEnabled(false));
      } else if (next === "active" && paused) {
        paused = false;
        void inTurn(() => room.localParticipant.setCameraEnabled(true));
      }
    });
    return () => subscription.remove();
  }, [room, inTurn]);

  const toggleMic = useCallback(async () => {
    if (!room) return;
    const on = !room.localParticipant.isMicrophoneEnabled;
    try {
      if (on && !(await askForMicrophone())) throw NOT_ALLOWED;
      await room.localParticipant.setMicrophoneEnabled(on);
    } catch (error) { latest.current.onProblem(deviceProblem(error, "microphone")); }
  }, [room]);

  const toggleCamera = useCallback(async () => {
    if (!room) return;
    await inTurn(async () => {
      const on = !room.localParticipant.isCameraEnabled;
      if (on && !(await askForCamera())) throw NOT_ALLOWED;
      await room.localParticipant.setCameraEnabled(on);
    });
  }, [room, inTurn]);

  /** Front to back camera and back, to show the place. */
  const flipCamera = useCallback(async () => {
    const track = room?.localParticipant.getTrackPublication(client.Track.Source.Camera)?.track as LocalVideoTrack | undefined;
    if (!room || !track) return;
    await inTurn(async () => {
      await track.restartTrack({ facingMode: rear ? "user" : "environment" });
      setRear(!rear);
      show(room);
    });
  }, [room, rear, client, inTurn, show]);

  const toggleHand = useCallback(() => {
    if (!room) return;
    const up = !handUp.current, me = room.localParticipant.identity;
    handUp.current = up;
    setHands(list => [...list.filter(identity => identity !== me), ...(up ? [me] : [])]);
    room.localParticipant.publishData(roomMessage({ up }), { reliable: true, topic: ROOM_HAND }).catch(() => undefined);
  }, [room]);

  const sendChat = useCallback(async (text: string) => {
    if (!room) return false;
    const id = requestId(), me = room.localParticipant;
    try { await me.publishData(roomMessage({ id, text }), { reliable: true, topic: ROOM_CHAT }); } catch { latest.current.onProblem("Your message was not sent. Try again."); return false; }
    setChat(list => [...list, { id, from: me.identity, name: me.name || "You", role: roleFrom(me.metadata), text, mine: true, at: Date.now() }].slice(-500));
    return true;
  }, [room]);

  const leave = useCallback(() => { if (room) void room.disconnect(); else latest.current.onLeave("left"); }, [room]);

  return { status, people, chat, hands, rear, toggleMic, toggleCamera, flipCamera, toggleHand, sendChat, leave };
}
export type RoomState = ReturnType<typeof useRoom>;
