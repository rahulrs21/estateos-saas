/*
 * The video server (docs/VIDEO_CALLS.md#setup). LIVEKIT_URL is the address
 * browsers connect to; the key and secret stay on the server and only sign
 * short-lived tokens for one person and one room.
 */
export interface VideoConfig { url: string; apiUrl: string; apiKey: string; apiSecret: string }
type Env = Record<string, string | undefined>;

/** The configuration, or null when video calls are not set up (or set up wrongly: `problem` says how, without values). */
export function videoConfig(env: Env = process.env): {config: VideoConfig; problem: null} | {config: null; problem: string} {
  const url = env.LIVEKIT_URL?.trim().replace(/\/+$/, "") ?? "", apiKey = env.LIVEKIT_API_KEY?.trim() ?? "", apiSecret = env.LIVEKIT_API_SECRET?.trim() ?? "";
  const missing = [["LIVEKIT_URL", url], ["LIVEKIT_API_KEY", apiKey], ["LIVEKIT_API_SECRET", apiSecret]].filter(([, value]) => !value).map(([name]) => name);
  if (missing.length) return {config: null, problem: `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not set.`};
  const local = /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url);
  if (!/^wss:\/\/[^/\s@]+$/.test(url) && !(local && env.NODE_ENV !== "production")) return {config: null, problem: "LIVEKIT_URL must be a wss:// address without a path."};
  if (apiSecret.length < 32) return {config: null, problem: "LIVEKIT_API_SECRET is too short (at least 32 characters)."};
  return {config: {url, apiUrl: url.replace(/^ws/, "http"), apiKey, apiSecret}, problem: null};
}
