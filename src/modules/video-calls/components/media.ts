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

export const canChooseSpeaker = () => typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
export const canShareScreen = () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices);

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
