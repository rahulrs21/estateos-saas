"use client";

/** Camera, microphone and speaker choices, shared by the setup screen and the call. */

export interface MediaChoice { audio: boolean; video: boolean; microphoneId?: string; cameraId?: string; speakerId?: string }

const KEY = "estateos.video.devices";
type Saved = Pick<MediaChoice, "microphoneId" | "cameraId" | "speakerId">;

/** The devices this person used last on this browser. A device that is gone falls back to the default. */
export function savedDevices(): Saved {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    const text = (name: string) => typeof value?.[name] === "string" ? value[name] as string : undefined;
    return {microphoneId: text("microphoneId"), cameraId: text("cameraId"), speakerId: text("speakerId")};
  } catch { return {}; }
}
export function rememberDevices(change: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify({...savedDevices(), ...change})); } catch { /* private browsing */ }
}

export function mediaProblem(error: unknown, device: "camera" | "microphone") {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return `Your browser is blocking the ${device}. Allow it from the icon next to the address bar, then try again.`;
  if (name === "NotFoundError" || name === "OverconstrainedError") return `No ${device} was found on this device.`;
  if (name === "NotReadableError" || name === "AbortError") return `The ${device} is being used by another app. Close that app and try again.`;
  return `The ${device} could not be started.`;
}

/** Calls play through the audio mixer (sound.ts), so it is the mixer that has to support choosing a speaker. */
export const canChooseSpeaker = () => typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype;
/** No phone browser lets a page share the screen. Some Android browsers list the function and then always refuse it. */
export const canShareScreen = () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices) && !/Android/i.test(navigator.userAgent);

/** A still photo as a video track, so a phone can show a floor plan or a property where others see a shared screen. */
export async function photoTrack(file: Blob): Promise<MediaStreamTrack> {
  const url = URL.createObjectURL(file), image = new Image();
  try { image.src = url; await image.decode(); } finally { URL.revokeObjectURL(url); }
  const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight)), even = (value: number) => Math.max(2, Math.round(value * scale / 2) * 2);
  const canvas = document.createElement("canvas"), paint = canvas.getContext("2d");
  canvas.width = even(image.naturalWidth); canvas.height = even(image.naturalHeight);
  const track = paint && canvas.captureStream(5).getVideoTracks()[0];
  if (!track) throw new Error("photo");
  // Drawn again and again: a canvas sends a frame only when it changes, and people who join later need one.
  const draw = () => { if (track.readyState === "ended") clearInterval(timer); else paint.drawImage(image, 0, 0, canvas.width, canvas.height); };
  const timer = setInterval(draw, 500);
  draw();
  return track;
}

/** A short, quiet two-note tone. Browsers may refuse sound before the first click; that is not an error. */
export function playTone(notes: readonly number[]) {
  try {
    const context = new AudioContext();
    if (context.state === "suspended") { void context.close(); return; }
    notes.forEach((frequency, index) => {
      const at = context.currentTime + index * 0.22, oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.08, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at); oscillator.stop(at + 0.21);
    });
    setTimeout(() => void context.close().catch(() => undefined), notes.length * 220 + 300);
  } catch { /* no audio output */ }
}
export const RING_TONE = [659, 784, 659, 784] as const;
export const KNOCK_TONE = [587, 784] as const;
