/*
 * The ringtone and the short tones of a call. Browsers keep a page silent until the person has clicked, tapped or
 * typed in it once, and some need a moment before a new audio context runs. So one context is shared: the first tap
 * anywhere in EstateOS unlocks it, it sleeps in between, and a call that arrives later can ring without another tap.
 */

const RING_LOOP_SECONDS = 3;
/** One phrase, played twice and followed by a pause: [start in seconds, frequency]. High enough for phone speakers. */
const PHRASE = [[0, 659.3], [0.15, 830.6], [0.3, 987.8], [0.45, 1318.5]] as const;
const RING_LOCK = "estateos-video-ring";

/** One turn of the ringtone. It ends in silence, so it loops without a click, and its peak stays below distortion. */
export function ringSamples(sampleRate: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(sampleRate * RING_LOOP_SECONDS));
  for (const start of [0, 0.85]) for (const [offset, frequency] of PHRASE) {
    const from = Math.round((start + offset) * sampleRate), length = Math.round(sampleRate * 0.9);
    for (let index = 0; index < length && from + index < samples.length; index++) {
      const time = index / sampleRate, turn = 2 * Math.PI * frequency * time;
      const envelope = Math.min(1, time / 0.006) * Math.exp(-5 * time) * Math.min(1, (length - index) / (0.05 * sampleRate));
      samples[from + index] += envelope * (Math.sin(turn) + 0.4 * Math.sin(2 * turn) + 0.15 * Math.sin(3 * turn));
    }
  }
  const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  return samples.map(value => value / peak * 0.85);
}

let context: AudioContext | null = null, unlocked = false, playing = 0;

function audio() {
  try { context ??= new AudioContext(); } catch { /* no audio output */ }
  return context;
}
const wake = () => context?.resume().catch(() => undefined);
function rest() { if (playing === 0) void context?.suspend().catch(() => undefined); }

/** Whether a ring that starts now would be heard. */
export const soundReady = () => unlocked || context?.state === "running";

/** Lets sound play later without a tap. Call it once per page; it returns the clean-up. */
export function unlockOnGesture() {
  const events = ["pointerdown", "touchend", "click", "keydown"] as const;
  const gesture = () => {
    if (unlocked && playing === 0) return;
    if (!audio()) return;
    void wake()?.then(() => { if (context?.state === "running") unlocked = true; rest(); });
  };
  for (const event of events) window.addEventListener(event, gesture, {capture: true, passive: true});
  return () => { for (const event of events) window.removeEventListener(event, gesture, {capture: true}); };
}

/**
 * Rings until the returned function is called. With EstateOS open in several tabs, only one of them makes the sound.
 * `onBlocked` runs if the browser refuses sound; the ring then starts by itself at the first tap or key.
 */
export function startRinging({quiet, onBlocked}: {quiet: boolean; onBlocked: (blocked: boolean) => void}) {
  const output = audio();
  if (!output) return () => undefined;
  playing++;
  let started = false, stopped = false, source: AudioBufferSourceNode | null = null, release = () => {};
  const waiting = new AbortController();
  const sound = () => {
    if (stopped) return;
    const samples = ringSamples(output.sampleRate), buffer = output.createBuffer(1, samples.length, output.sampleRate), gain = output.createGain();
    buffer.copyToChannel(samples, 0);
    source = output.createBufferSource(); source.buffer = buffer; source.loop = true; gain.gain.value = quiet ? 0.25 : 1;
    source.connect(gain).connect(output.destination); source.start();
  };
  const start = () => {
    if (started || stopped || output.state !== "running") return;
    started = true; onBlocked(false);
    if (!navigator.locks) { sound(); return; }
    navigator.locks.request(RING_LOCK, {signal: waiting.signal}, () => { sound(); return stopped ? undefined : new Promise<void>(done => { release = done; }); }).catch(() => undefined);
  };
  output.addEventListener("statechange", start);
  void wake(); start();
  const refused = setTimeout(() => { if (!started) onBlocked(true); }, 800);
  return () => {
    if (stopped) return;
    stopped = true; playing--;
    clearTimeout(refused); output.removeEventListener("statechange", start); waiting.abort(); source?.stop(); release(); rest();
  };
}

/** A short tone, such as a client waiting to join. Without permission to play sound it does nothing. */
export async function playTone(notes: readonly number[]) {
  const output = audio();
  if (!output) return;
  playing++;
  try {
    await Promise.race([wake(), new Promise(done => setTimeout(done, 800))]);
    if (output.state !== "running") return;
    notes.forEach((frequency, index) => {
      const at = output.currentTime + 0.02 + index * 0.22, oscillator = output.createOscillator(), gain = output.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.25, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      oscillator.connect(gain).connect(output.destination);
      oscillator.start(at); oscillator.stop(at + 0.21);
    });
    await new Promise(done => setTimeout(done, notes.length * 220 + 300));
  } finally { playing--; rest(); }
}
export const KNOCK_TONE = [587, 784] as const;

/** Runs `check` regularly, also in a background tab, where browsers slow a page's own timers to once a minute. */
export function keepChecking(check: () => void, milliseconds: number) {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${Number(milliseconds)})`], {type: "text/javascript"}));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = check;
    return () => worker.terminate();
  } catch {
    const timer = setInterval(check, milliseconds);
    return () => clearInterval(timer);
  }
}
