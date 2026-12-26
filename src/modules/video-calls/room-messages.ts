/*
 * What people in a call send each other through the room (docs/VIDEO_CALLS.md): chat, raised hands and
 * "look again". Pure and shared, so the website, guests in a browser and the phone app understand one another.
 */

export const ROOM_CHAT = "estateos.chat";
export const ROOM_HAND = "estateos.hand";
export const ROOM_REFRESH = "estateos.refresh";
export const MAX_CHAT = 1000;
const MAX_PAYLOAD_BYTES = 8192;

export type LeaveReason = "left" | "ended" | "removed" | "elsewhere" | "failed" | "lost";
export type RoomRole = "HOST" | "MEMBER" | "GUEST";
export interface ChatLine { id: string; from: string; name: string; role: RoomRole; text: string; mine: boolean; at: number }

/** The role comes from the signed token, so it can be shown as fact. Anything unexpected is a guest. */
export function roleFrom(metadata: string | undefined): RoomRole {
  try {
    const role = (JSON.parse(metadata ?? "{}") as {role?: unknown} | null)?.role;
    return role === "HOST" || role === "MEMBER" ? role : "GUEST";
  } catch { return "GUEST"; }
}

export const roomMessage = (content: {id: string; text: string} | {up: boolean}) => new TextEncoder().encode(JSON.stringify(content));

/** Reads what someone sent. Guests can send anything, so whatever does not fit is ignored. */
export function readRoomMessage(topic: string | undefined, payload: Uint8Array): {type: "chat"; id: string; text: string} | {type: "hand"; up: boolean} | null {
  if (payload.byteLength > MAX_PAYLOAD_BYTES) return null;
  let data: {id?: unknown; text?: unknown; up?: unknown} | null;
  try { data = JSON.parse(new TextDecoder().decode(payload)); } catch { return null; }
  if (!data || typeof data !== "object") return null;
  if (topic === ROOM_HAND) return {type: "hand", up: data.up === true};
  if (topic === ROOM_CHAT && typeof data.text === "string" && data.text.trim()) return {type: "chat", id: String(data.id).slice(0, 40), text: data.text.slice(0, MAX_CHAT)};
  return null;
}
