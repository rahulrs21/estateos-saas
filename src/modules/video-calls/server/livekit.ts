import "server-only";

import { AccessToken, DataPacket_Kind, RoomServiceClient, TrackSource, TwirpError, WebhookReceiver } from "livekit-server-sdk";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { MAX_PARTICIPANTS, roomName } from "../model";
import { videoConfig, type VideoConfig } from "./config";

/** Long enough to connect after joining; LiveKit renews it for people already in the room. */
const TOKEN_SECONDS = 10 * 60;

export function requireVideoConfig(): VideoConfig {
  const {config, problem} = videoConfig();
  if (!config) {
    console.warn(JSON.stringify({event: "video.not_configured", problem}));
    throw new WorkspaceError("VIDEO_NOT_CONFIGURED", 503, "Video calls are not set up yet. Ask your administrator to connect the video service.");
  }
  return config;
}

const rooms = (config: VideoConfig) => new RoomServiceClient(config.apiUrl, config.apiKey, config.apiSecret, {requestTimeout: 8});
const isMissing = (error: unknown) => error instanceof TwirpError && (error.status === 404 || error.code === "not_found");

async function reach<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); } catch (error) {
    if (isMissing(error)) throw error;
    console.error(JSON.stringify({event: "video.service_error", name: error instanceof Error ? error.name : "Error", code: error instanceof TwirpError ? error.code : undefined}));
    throw new WorkspaceError("VIDEO_UNAVAILABLE", 503, "The video service could not be reached. Try again in a moment.");
  }
}

/** Creates the room (harmless when it exists): it closes by itself a minute after the last person leaves. */
export async function openRoom(callId: string) {
  const config = requireVideoConfig();
  await reach(() => rooms(config).createRoom({name: roomName(callId), emptyTimeout: 10 * 60, departureTimeout: 60, maxParticipants: MAX_PARTICIPANTS}));
}

export interface VideoConnection { url: string; token: string }

/**
 * A token for one person and one room. The name and role are inside the
 * signature and participants cannot edit them, so a guest can never present
 * themselves as staff.
 */
export async function connectionFor(callId: string, person: {identity: string; name: string; role: "HOST" | "MEMBER" | "GUEST"}): Promise<VideoConnection> {
  const config = requireVideoConfig();
  const token = new AccessToken(config.apiKey, config.apiSecret, {identity: person.identity, name: person.name, ttl: TOKEN_SECONDS, metadata: JSON.stringify({role: person.role})});
  token.addGrant({
    room: roomName(callId), roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true, canUpdateOwnMetadata: false,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
  });
  return {url: config.url, token: await token.toJwt()};
}

export async function closeRoom(callId: string) {
  const config = requireVideoConfig();
  try { await reach(() => rooms(config).deleteRoom(roomName(callId))); } catch (error) { if (!isMissing(error)) throw error; }
}

/** Which of these calls have a room open now. */
export async function openRooms(callIds: string[]): Promise<Set<string>> {
  const config = requireVideoConfig();
  const found = await reach(() => rooms(config).listRooms(callIds.map(roomName)));
  return new Set(found.map(room => room.name));
}

export async function removeFromRoom(callId: string, identity: string) {
  const config = requireVideoConfig();
  try { await reach(() => rooms(config).removeParticipant(roomName(callId), identity)); } catch (error) { if (!isMissing(error)) throw error; }
}

/** Mutes a person's microphone. They can turn it back on themselves. */
export async function muteInRoom(callId: string, identity: string) {
  const config = requireVideoConfig(), service = rooms(config);
  try {
    const person = await reach(() => service.getParticipant(roomName(callId), identity));
    for (const track of person.tracks) if (track.source === TrackSource.MICROPHONE && !track.muted) await reach(() => service.mutePublishedTrack(roomName(callId), identity, track.sid, true));
  } catch (error) { if (!isMissing(error)) throw error; }
}

/** Tells the members' screens to reload the waiting list. Best effort: they also check by themselves. */
export async function nudgeRoom(callId: string) {
  const {config} = videoConfig();
  if (!config) return;
  try { await rooms(config).sendData(roomName(callId), new TextEncoder().encode("{}"), DataPacket_Kind.RELIABLE, {topic: "estateos.refresh"}); } catch { /* nobody is in the room yet */ }
}

/** A LiveKit webhook, after its signature and body hash were checked; null when it is not genuine. */
export async function verifiedWebhook(body: string, authorization: string | null) {
  const config = requireVideoConfig();
  try { return await new WebhookReceiver(config.apiKey, config.apiSecret).receive(body, authorization ?? undefined); } catch { return null; }
}
