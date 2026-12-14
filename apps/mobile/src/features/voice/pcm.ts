/*
 * Raw audio for voice mode (docs/mobile/PLAN.md, voice spike). Deepgram's Flux socket takes
 * 16-bit little-endian PCM ("linear16") at 16 kHz, mono; ElevenLabs streams 16-bit PCM at 24 kHz.
 * The phone's audio library works in float samples (-1 to 1), so these convert between them.
 */

/** Float samples to 16-bit little-endian PCM bytes, clipping anything outside -1..1. */
export function floatToPcm16(samples: Float32Array): Uint8Array {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(index * 2, sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff), true);
  }
  return bytes;
}

/** 16-bit little-endian PCM bytes to float samples (a trailing odd byte is ignored). */
export function pcm16ToFloat(bytes: Uint8Array): Float32Array<ArrayBuffer> {
  const count = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, count * 2);
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index += 1) samples[index] = view.getInt16(index * 2, true) / 0x8000;
  return samples;
}

/**
 * Linear resampling, for a microphone that does not honour the requested rate (the library
 * says the rate "may differ depending on hardware") and to play 16 kHz audio at 24 kHz.
 */
export function resample(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || !samples.length) return samples;
  const length = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const out = new Float32Array(length);
  const step = fromRate / toRate;
  for (let index = 0; index < length; index += 1) {
    const position = index * step;
    const left = Math.floor(position);
    const right = Math.min(left + 1, samples.length - 1);
    const fraction = position - left;
    out[index] = (samples[left] ?? 0) * (1 - fraction) + (samples[right] ?? 0) * fraction;
  }
  return out;
}

/** Loudness from 0 to 1 (root mean square, scaled so normal speech fills most of a meter). */
export function level(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.min(1, Math.sqrt(sum / samples.length) * 4);
}

/** Timing of microphone chunks, to judge whether streaming to a speech service keeps up. */
export class ChunkStats {
  chunks = 0;
  frames = 0;
  bytes = 0;
  sampleRate = 0;
  private first: number | null = null;
  private last: number | null = null;
  private gaps: number[] = [];

  add(frames: number, sampleRate: number, bytes: number, at: number) {
    this.chunks += 1;
    this.frames += frames;
    this.bytes += bytes;
    this.sampleRate = sampleRate;
    if (this.last !== null) this.gaps.push(at - this.last);
    if (this.first === null) this.first = at;
    this.last = at;
  }

  /** Average milliseconds between chunks, and the longest gap (a long one means audio would arrive late). */
  summary() {
    const average = this.gaps.length ? this.gaps.reduce((total, gap) => total + gap, 0) / this.gaps.length : 0;
    const longest = this.gaps.length ? Math.max(...this.gaps) : 0;
    const seconds = this.first !== null && this.last !== null ? (this.last - this.first) / 1000 : 0;
    return {
      chunks: this.chunks,
      sampleRate: this.sampleRate,
      averageGapMs: Math.round(average),
      longestGapMs: Math.round(longest),
      bytesPerSecond: seconds > 0 ? Math.round(this.bytes / seconds) : 0,
      seconds: Math.round(seconds * 10) / 10,
    };
  }
}

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_VALUES = new Int16Array(128).fill(-1);
for (let index = 0; index < BASE64.length; index += 1) BASE64_VALUES[BASE64.charCodeAt(index)] = index;

/** Base64 to bytes (the speech service sends audio as base64). Padding, whitespace and unknown characters are skipped. */
export function decodeBase64(value: string): Uint8Array {
  const out = new Uint8Array(Math.floor((value.length * 3) / 4));
  let length = 0;
  let bits = 0;
  let count = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const digit = code < 128 ? BASE64_VALUES[code] ?? -1 : -1;
    if (digit < 0) continue;
    bits = (bits << 6) | digit;
    count += 6;
    if (count >= 8) {
      count -= 8;
      out[length] = (bits >> count) & 0xff;
      length += 1;
    }
  }
  return out.slice(0, length);
}
