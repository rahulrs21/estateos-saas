import { roleFrom, type LeaveReason, type RoomRole } from "@estateos/shared/video";
import type { DisconnectReason, Participant, Track, TrackPublication } from "livekit-client";

import type { VideoLibrary } from "./native";

/* What the call screen shows, from LiveKit's room. Without React, so it can be tested. */

/** What LiveKit's VideoTrack draws. */
export interface TrackReference { participant: Participant; publication: TrackPublication; source: Track.Source }

export interface Person {
  identity: string; name: string; role: RoomRole; local: boolean; speaking: boolean; micOn: boolean; cameraOn: boolean; poor: boolean;
  camera: TrackReference | null;
  /** What they share from a computer. */
  screen: TrackReference | null;
}

type Client = Pick<VideoLibrary["client"], "ConnectionQuality" | "DisconnectReason" | "Track">;

export function describePerson(participant: Participant, { ConnectionQuality, Track }: Client): Person {
  const track = (source: typeof Track.Source.Camera | typeof Track.Source.ScreenShare): TrackReference | null => {
    const publication = participant.getTrackPublication(source);
    return publication?.track && !publication.isMuted ? { participant, publication, source } : null;
  };
  return {
    identity: participant.identity,
    name: participant.name || "Participant",
    role: roleFrom(participant.metadata),
    local: participant.isLocal,
    speaking: participant.isSpeaking,
    micOn: participant.isMicrophoneEnabled,
    cameraOn: participant.isCameraEnabled,
    poor: participant.connectionQuality === ConnectionQuality.Poor || participant.connectionQuality === ConnectionQuality.Lost,
    camera: track(Track.Source.Camera),
    screen: track(Track.Source.ScreenShare),
  };
}

/** Why the room closed, as the website reads it. */
export function leaveReason(reason: DisconnectReason | undefined, { DisconnectReason: Reason }: Client): LeaveReason {
  if (reason === Reason.CLIENT_INITIATED) return "left";
  if (reason === Reason.ROOM_DELETED || reason === Reason.ROOM_CLOSED) return "ended";
  if (reason === Reason.PARTICIPANT_REMOVED) return "removed";
  if (reason === Reason.DUPLICATE_IDENTITY) return "elsewhere";
  return "lost";
}

/** What to say when the call closed; nothing after leaving it oneself. */
export const LEAVE_MESSAGES: Record<LeaveReason, string | null> = {
  left: null,
  ended: "The video call has ended",
  removed: "The host removed you from the call",
  elsewhere: "You joined this call on another device",
  failed: "The call could not connect. Check your internet and try again.",
  lost: "The connection to the call was lost. Join again to continue.",
};

export interface Tile { key: string; person: Person; source: "camera" | "screen" }

/** One tile per person, and one before it for what they share. */
export const tilesOf = (people: readonly Person[]): Tile[] => people.flatMap(person => [
  ...(person.screen ? [{ key: `${person.identity}:screen`, person, source: "screen" as const }] : []),
  { key: `${person.identity}:camera`, person, source: "camera" as const },
]);

/** The tile shown large: the one the member chose, else what someone else shares, else none. */
export const focusOf = (tiles: readonly Tile[], pinned: string | null): Tile | null =>
  tiles.find(tile => tile.key === pinned) ?? tiles.find(tile => tile.source === "screen" && !tile.person.local) ?? null;

/** Tiles in rows for a phone held upright: up to two people below each other, more in two columns. */
export function tileRows(tiles: readonly Tile[]): Tile[][] {
  const perRow = tiles.length <= 2 ? 1 : 2;
  const rows: Tile[][] = [];
  for (let index = 0; index < tiles.length; index += perRow) rows.push(tiles.slice(index, index + perRow));
  return rows;
}

/** "4:07", or "1:02:09" from an hour on. */
export function callLength(startedAt: string | null, now: number): string | null {
  if (!startedAt) return null;
  const seconds = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
  if (!Number.isFinite(seconds)) return null;
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
  return hours ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`;
}

/** Why the microphone or camera did not start, and what helps. */
export function deviceProblem(error: unknown, device: "microphone" | "camera"): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return `EstateOS may not use the ${device}. Allow it in your phone's Settings.`;
  return `The ${device} could not start. Close other apps that use it and try again.`;
}

/** Android's names for where the sound comes out, in the order to offer them. */
const OUTPUTS: Record<string, string> = { speaker: "Speaker", earpiece: "Phone", headset: "Headphones", bluetooth: "Bluetooth" };
export const soundOutputs = (available: readonly string[]) => Object.entries(OUTPUTS).filter(([id]) => available.includes(id)).map(([id, label]) => ({ id, label }));
