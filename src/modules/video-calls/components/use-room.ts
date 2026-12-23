"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ConnectionQuality, DisconnectReason, Room, RoomEvent, Track, type LocalVideoTrack, type Participant, type RemoteAudioTrack } from "livekit-client";
import { toast } from "sonner";
import { BACKGROUND_PROBLEM, BackgroundError, backgroundMode, createBackground, rememberBackground, savedBackground, type BackgroundId } from "./background";
import { mediaProblem, photoTrack, rememberDevices, type MediaChoice } from "./media";
import { cleanVolume, openMixer, outputFor, rememberVolume, savedVolume, type Output } from "./sound";

export type LeaveReason = "left" | "ended" | "removed" | "elsewhere" | "failed" | "lost";
export type Role = "HOST" | "MEMBER" | "GUEST";
export interface Person {
  identity: string; name: string; role: Role; local: boolean; speaking: boolean; micOn: boolean; cameraOn: boolean; poor: boolean;
  camera: Track | null; screen: Track | null;
  /** Your own front camera is shown like a mirror. The back camera is not, or text in the room would read backwards. */
  mirror: boolean;
}
export interface ChatLine { id: string; from: string; name: string; role: Role; text: string; mine: boolean; at: number }

const CHAT = "estateos.chat", HAND = "estateos.hand", REFRESH = "estateos.refresh";
export const MAX_CHAT = 1000;

/** The role comes from the signed token, so it can be shown as fact. Anything unexpected is a guest. */
function roleOf(participant: Participant): Role {
  try {
    const role = (JSON.parse(participant.metadata ?? "{}") as {role?: unknown}).role;
    return role === "HOST" || role === "MEMBER" ? role : "GUEST";
  } catch { return "GUEST"; }
}

function describe(participant: Participant): Person {
  const camera = participant.getTrackPublication(Track.Source.Camera), screen = participant.getTrackPublication(Track.Source.ScreenShare);
  return {
    identity: participant.identity, name: participant.name || "Participant", role: roleOf(participant), local: participant.isLocal, speaking: participant.isSpeaking,
    micOn: participant.isMicrophoneEnabled, cameraOn: participant.isCameraEnabled, poor: participant.connectionQuality === ConnectionQuality.Poor || participant.connectionQuality === ConnectionQuality.Lost,
    camera: camera && !camera.isMuted ? camera.track ?? null : null, screen: screen?.track ?? null,
    mirror: participant.isLocal && camera?.track?.mediaStreamTrack.getSettings().facingMode !== "environment",
  };
}
const everyone = (room: Room) => [room.localParticipant, ...room.remoteParticipants.values()].map(describe);

function audioTracks(room: Room) {
  const found: {id: string; track: Track}[] = [];
  for (const participant of room.remoteParticipants.values()) for (const publication of participant.trackPublications.values()) {
    if (publication.kind === Track.Kind.Audio && publication.track) found.push({id: publication.trackSid, track: publication.track});
  }
  return found;
}

function reasonOf(reason: DisconnectReason | undefined): LeaveReason {
  if (reason === DisconnectReason.CLIENT_INITIATED) return "left";
  if (reason === DisconnectReason.ROOM_DELETED || reason === DisconnectReason.ROOM_CLOSED) return "ended";
  if (reason === DisconnectReason.PARTICIPANT_REMOVED) return "removed";
  if (reason === DisconnectReason.DUPLICATE_IDENTITY) return "elsewhere";
  return "lost";
}

type Picture = {background: BackgroundId; rear: boolean; cameraId: string | undefined; effect: Awaited<ReturnType<typeof createBackground>> | null; queue: Promise<unknown>};
/** Camera changes run one after another, however fast someone clicks. */
const inTurn = (picture: Picture, change: () => Promise<void>) => { const next = picture.queue.then(change); picture.queue = next.catch(() => undefined); return next; };
const cameraProblem = (error: unknown) => error instanceof BackgroundError ? `${BACKGROUND_PROBLEM} Your camera stays off. Choose another background in Settings, or none.` : mediaProblem(error, "camera");

/**
 * Turns the camera on. A chosen background is part of the picture before it is published, so the real room is
 * never shown first, and the camera stays off if the background fails. The back camera shows the place, so it has none.
 */
async function startCamera(room: Room, picture: Picture) {
  const me = room.localParticipant;
  if (me.getTrackPublication(Track.Source.Camera)) { await me.setCameraEnabled(true); return; }
  const effect = picture.background !== "none" && !picture.rear ? await createBackground(picture.background) : null;
  try {
    await me.setCameraEnabled(true, {...(picture.rear ? {facingMode: "environment"} : picture.cameraId ? {deviceId: picture.cameraId} : {}), ...(effect ? {processor: effect} : {})});
    picture.effect = effect;
  } catch (error) { throw effect && !(error instanceof DOMException) ? new BackgroundError(error) : error; }
}
async function dropCamera(room: Room, picture: Picture) {
  const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
  if (track) await room.localParticipant.unpublishTrack(track, true);
  picture.effect = null;
}

/** One person's connection to one room: people, chat, raised hands and devices, as plain React state. */
export function useRoom({connection, media, onLeave, onRefresh}: {connection: {url: string; token: string}; media: MediaChoice; onLeave: (reason: LeaveReason) => void; onRefresh?: () => void}) {
  const [room, setRoom] = useState<Room | null>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "reconnecting">("connecting");
  const [people, setPeople] = useState<Person[]>([]);
  const [audio, setAudio] = useState<{id: string; track: Track}[]>([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [hands, setHands] = useState<readonly string[]>([]);
  const [devices, setDevices] = useState<Required<Pick<MediaChoice, "microphoneId" | "cameraId" | "speakerId">>>({microphoneId: media.microphoneId ?? "", cameraId: media.cameraId ?? "", speakerId: media.speakerId ?? ""});

  // The room is opened once with what was chosen on the setup screen; later changes go through the controls.
  const start = useRef({connection, media});
  const handlers = useRef({onLeave, onRefresh});
  const handUp = useRef(false);
  const [background, setBackground] = useState<BackgroundId>(savedBackground);
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [rearCamera, setRearCamera] = useState(false);
  const picture = useRef<Picture>({background, rear: false, cameraId: media.cameraId, effect: null, queue: Promise.resolve()});
  const [volume, setVolume] = useState(savedVolume);
  const sound = useRef<{context: AudioContext | null; volume: number; outputs: Map<Track, Output>}>({context: null, volume, outputs: new Map()});
  useEffect(() => { handlers.current = {onLeave, onRefresh}; });

  useEffect(() => {
    const {connection, media} = start.current;
    let closed = false;
    const mixer = openMixer(media.speakerId), mix = sound.current;
    mix.context = mixer;
    const next = new Room({
      adaptiveStream: true, dynacast: true, ...(mixer ? {webAudioMix: {audioContext: mixer}} : {}),
      audioCaptureDefaults: {echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(media.microphoneId ? {deviceId: media.microphoneId} : {})},
      ...(media.speakerId ? {audioOutput: {deviceId: media.speakerId}} : {}),
    });
    const showSound = () => { if (!closed) setAudioBlocked(mixer ? mixer.state !== "running" : !next.canPlaybackAudio); };
    // Phones pause sound for an incoming phone call or a locked screen. Start it again as soon as the browser allows.
    const wake = () => { if (mixer && !closed && mixer.state !== "running" && mixer.state !== "closed") void mixer.resume().catch(() => undefined); };
    mixer?.addEventListener("statechange", showSound);
    document.addEventListener("visibilitychange", wake);
    document.addEventListener("pointerdown", wake);
    if (mixer) {
      next.on(RoomEvent.TrackSubscribed, (track, publication) => {
        if (track.kind !== Track.Kind.Audio) return;
        const output = outputFor(mixer, publication.source === Track.Source.ScreenShareAudio ? "screen" : "voice", mix.volume);
        mix.outputs.set(track, output);
        (track as RemoteAudioTrack).setWebAudioPlugins(output.nodes);
      });
      next.on(RoomEvent.TrackUnsubscribed, track => { mix.outputs.delete(track); });
    }
    const leave = (reason: LeaveReason) => { if (!closed) { closed = true; handlers.current.onLeave(reason); } };
    const refresh = () => { if (!closed) { setPeople(everyone(next)); setAudio(audioTracks(next)); } };
    const sendHand = (to?: string[]) => void next.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({up: handUp.current})), {reliable: true, topic: HAND, destinationIdentities: to}).catch(() => undefined);

    for (const event of [
      RoomEvent.TrackPublished, RoomEvent.TrackUnpublished, RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished, RoomEvent.ParticipantNameChanged, RoomEvent.ParticipantMetadataChanged, RoomEvent.ConnectionQualityChanged, RoomEvent.Reconnected,
    ] as const) next.on(event, refresh);
    next.on(RoomEvent.ParticipantConnected, person => { refresh(); if (handUp.current) sendHand([person.identity]); handlers.current.onRefresh?.(); });
    next.on(RoomEvent.ParticipantDisconnected, person => { refresh(); setHands(list => list.filter(identity => identity !== person.identity)); handlers.current.onRefresh?.(); });
    next.on(RoomEvent.ActiveSpeakersChanged, speakers => { refresh(); const other = speakers.find(person => !person.isLocal); if (other) setSpeaker(other.identity); });
    next.on(RoomEvent.AudioPlaybackStatusChanged, showSound);
    next.on(RoomEvent.Reconnecting, () => setStatus("reconnecting"));
    next.on(RoomEvent.SignalReconnecting, () => setStatus("reconnecting"));
    next.on(RoomEvent.Reconnected, () => setStatus("connected"));
    next.on(RoomEvent.Disconnected, reason => leave(reasonOf(reason)));
    next.on(RoomEvent.DataReceived, (payload, person, _kind, topic) => {
      if (topic === REFRESH) { handlers.current.onRefresh?.(); return; }
      if (!person || payload.byteLength > 8192) return;
      let data: {id?: unknown; text?: unknown; up?: unknown};
      try { data = JSON.parse(new TextDecoder().decode(payload)); } catch { return; }
      if (!data || typeof data !== "object") return;
      if (topic === HAND) setHands(list => [...list.filter(identity => identity !== person.identity), ...(data.up === true ? [person.identity] : [])]);
      if (topic === CHAT && typeof data.text === "string" && data.text.trim()) {
        const line: ChatLine = {id: `${person.identity}:${String(data.id).slice(0, 40)}`, from: person.identity, name: person.name || "Participant", role: roleOf(person), text: data.text.slice(0, MAX_CHAT), mine: false, at: Date.now()};
        setChat(list => list.some(item => item.id === line.id) ? list : [...list, line].slice(-500));
      }
    });

    void (async () => {
      try { await next.connect(connection.url, connection.token); } catch { leave("failed"); return; }
      if (closed) { void next.disconnect(); return; }
      setRoom(next); setStatus("connected"); refresh(); wake(); showSound();
      // One at a time, so a missing camera never costs the person their microphone.
      if (media.audio) await next.localParticipant.setMicrophoneEnabled(true).catch((error: unknown) => { if (!closed) toast.error(mediaProblem(error, "microphone")); });
      if (media.video && !closed) await startCamera(next, picture.current).catch((error: unknown) => { if (!closed) toast.error(cameraProblem(error)); });
      refresh();
    })();
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", wake); document.removeEventListener("pointerdown", wake);
      mix.outputs.clear(); mix.context = null;
      void next.disconnect().catch(() => undefined).finally(() => { void mixer?.close().catch(() => undefined); });
    };
  }, []);

  const toggleMic = useCallback(async () => {
    if (!room) return;
    try { await room.localParticipant.setMicrophoneEnabled(!room.localParticipant.isMicrophoneEnabled); } catch (error) { toast.error(mediaProblem(error, "microphone")); }
  }, [room]);
  const toggleCamera = useCallback(async () => {
    if (!room) return;
    await inTurn(picture.current, async () => {
      try { if (room.localParticipant.isCameraEnabled) await room.localParticipant.setCameraEnabled(false); else await startCamera(room, picture.current); } catch (error) { toast.error(cameraProblem(error)); }
    });
  }, [room]);
  const chooseBackground = useCallback(async (id: BackgroundId) => {
    if (!room) return;
    await inTurn(picture.current, async () => {
      const now = picture.current, before = now.background, camera = room.localParticipant.getTrackPublication(Track.Source.Camera);
      setBackground(id); setBackgroundBusy(true);
      try {
        now.background = id;
        // Off: the next start opens a fresh picture with the new background already in it.
        if (camera?.isMuted) await dropCamera(room, now);
        else if (camera?.track && !now.rear) {
          const track = camera.track as LocalVideoTrack;
          if (id === "none") { await track.stopProcessor(); now.effect = null; }
          else if (now.effect) await now.effect.switchTo(backgroundMode(id));
          else { const effect = await createBackground(id); await track.setProcessor(effect); now.effect = effect; }
        }
        rememberBackground(id);
      } catch { now.background = before; setBackground(before); toast.error(BACKGROUND_PROBLEM); } finally { setBackgroundBusy(false); setPeople(everyone(room)); }
    });
  }, [room]);
  /** Front to back camera and back, on phones. A phone opens one camera at a time, so the first is closed before the second. */
  const flipCamera = useCallback(async () => {
    if (!room) return;
    await inTurn(picture.current, async () => {
      const now = picture.current;
      try { now.rear = !now.rear; setRearCamera(now.rear); await dropCamera(room, now); await startCamera(room, now); } catch (error) { toast.error(cameraProblem(error)); } finally { setPeople(everyone(room)); }
    });
  }, [room]);
  const sharePhoto = useCallback(async (file: File) => {
    if (!room) return;
    let track: MediaStreamTrack | undefined;
    try {
      track = await photoTrack(file);
      if (room.localParticipant.isScreenShareEnabled) await room.localParticipant.setScreenShareEnabled(false);
      await room.localParticipant.publishTrack(track, {source: Track.Source.ScreenShare, name: "photo", simulcast: false});
    } catch { track?.stop(); toast.error("That photo could not be shared. Try a JPG or PNG."); }
  }, [room]);
  const toggleScreen = useCallback(async () => {
    if (!room) return;
    try { await room.localParticipant.setScreenShareEnabled(!room.localParticipant.isScreenShareEnabled, {audio: true, selfBrowserSurface: "exclude"}); } catch (error) {
      if (!(error instanceof Error && error.name === "NotAllowedError")) toast.error("Your screen could not be shared."); // closing the picker is not an error
    }
  }, [room]);
  const toggleHand = useCallback(() => {
    if (!room) return;
    handUp.current = !handUp.current;
    const up = handUp.current, me = room.localParticipant.identity;
    setHands(list => [...list.filter(identity => identity !== me), ...(up ? [me] : [])]);
    room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({up})), {reliable: true, topic: HAND}).catch(() => undefined);
  }, [room]);
  const sendChat = useCallback(async (text: string) => {
    if (!room) return false;
    const id = crypto.randomUUID(), me = room.localParticipant;
    try { await me.publishData(new TextEncoder().encode(JSON.stringify({id, text})), {reliable: true, topic: CHAT}); } catch { toast.error("Your message was not sent. Try again."); return false; }
    setChat(list => [...list, {id, from: me.identity, name: me.name || "You", role: roleOf(me), text, mine: true, at: Date.now()}].slice(-500));
    return true;
  }, [room]);
  const chooseDevice = useCallback(async (kind: "audioinput" | "videoinput" | "audiooutput", deviceId: string) => {
    if (!room) return;
    try {
      await room.switchActiveDevice(kind, deviceId);
      if (kind === "videoinput") picture.current.cameraId = deviceId;
      const change = kind === "audioinput" ? {microphoneId: deviceId} : kind === "videoinput" ? {cameraId: deviceId} : {speakerId: deviceId};
      rememberDevices(change); setDevices(current => ({...current, ...change}));
    } catch { toast.error("That device could not be used."); }
  }, [room]);
  const unlockAudio = useCallback(() => { void sound.current.context?.resume().catch(() => undefined); void room?.startAudio().catch(() => undefined); }, [room]);
  const changeVolume = useCallback((value: number) => {
    const next = cleanVolume(value);
    sound.current.volume = next; setVolume(next); rememberVolume(next);
    for (const output of sound.current.outputs.values()) output.setVolume(next);
  }, []);
  const leave = useCallback(() => { if (room) void room.disconnect(); else handlers.current.onLeave("left"); }, [room]);

  return {status, people, audio, audioBlocked, speaker, chat, hands, devices, background, backgroundBusy, chooseBackground, rearCamera, flipCamera, sharePhoto, toggleMic, toggleCamera, toggleScreen, toggleHand, sendChat, chooseDevice, unlockAudio, volume, changeVolume, leave};
}
export type RoomState = ReturnType<typeof useRoom>;
