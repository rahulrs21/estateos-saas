"use client";

/*
 * How other people sound. Browsers play a call at the level it was sent, which is often quiet, and an audio
 * element cannot go above that. So sound runs through the browser's audio mixer: voices are lifted and evened
 * out, and a limiter keeps loud people from distorting.
 */

const KEY = "estateos.video.volume";
export const MAX_VOLUME = 200, NORMAL_VOLUME = 100;
/** Percent. 100 is the normal, already lifted level. */
export const cleanVolume = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.min(MAX_VOLUME, Math.max(0, Math.round(value))) : NORMAL_VOLUME;
export function savedVolume() { try { const saved = localStorage.getItem(KEY); return saved === null ? NORMAL_VOLUME : cleanVolume(Number(saved)); } catch { return NORMAL_VOLUME; } }
export function rememberVolume(value: number) { try { localStorage.setItem(KEY, String(value)); } catch { /* private browsing */ } }

/** Before the leveller: +6 dB, so a quiet voice reaches it. */
const VOICE_LIFT = 2;

function compressor(context: AudioContext, settings: {threshold: number; knee: number; ratio: number; attack: number; release: number}) {
  const node = context.createDynamicsCompressor();
  for (const [name, value] of Object.entries(settings)) node[name as keyof typeof settings].value = value;
  return node;
}

export interface Output { nodes: AudioNode[]; setVolume: (percent: number) => void }

/** Voices are lifted and levelled. A shared tab's own sound (music, a video) is only kept from distorting. */
export function outputFor(context: AudioContext, source: "voice" | "screen", percent: number): Output {
  const lift = source === "voice" ? VOICE_LIFT : 1, level = context.createGain();
  level.gain.value = lift * percent / 100;
  // The browser adds make-up gain to a compressor by itself: about 11 dB for the leveller, 3.4 dB for the limiter, which is taken off again.
  const limiter = compressor(context, {threshold: -6, knee: 0, ratio: 20, attack: 0.002, release: 0.1}), trim = context.createGain();
  trim.gain.value = 0.67;
  return {
    nodes: [level, ...(source === "voice" ? [compressor(context, {threshold: -24, knee: 12, ratio: 4, attack: 0.005, release: 0.2})] : []), limiter, trim],
    setVolume: next => level.gain.setTargetAtTime(lift * next / 100, context.currentTime, 0.03),
  };
}

/** Null where the browser has no mixer: the call then plays the plain sound. */
export function openMixer(speakerId: string | undefined): AudioContext | null {
  try {
    const context = new AudioContext({latencyHint: "interactive"});
    if (speakerId && speakerId !== "default" && "setSinkId" in context) void (context as AudioContext & {setSinkId: (id: string) => Promise<void>}).setSinkId(speakerId).catch(() => undefined); // unplugged: the default speaker plays
    return context;
  } catch { return null; }
}
