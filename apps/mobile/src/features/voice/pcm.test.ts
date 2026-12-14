import { ChunkStats, decodeBase64, floatToPcm16, level, pcm16ToFloat, resample } from "./pcm";

describe("voice audio conversion", () => {
  it("turns float samples into Deepgram's 16-bit little-endian PCM and back", () => {
    const bytes = floatToPcm16(new Float32Array([0, 1, -1, 0.5, 2, -2]));
    expect(bytes.byteLength).toBe(12);
    expect(Array.from(bytes.slice(0, 6))).toEqual([0x00, 0x00, 0xff, 0x7f, 0x00, 0x80]); // 0, 32767, -32768 (little-endian)
    const back = pcm16ToFloat(bytes);
    expect(back[0]).toBe(0);
    expect(back[1]).toBeCloseTo(1, 3);
    expect(back[2]).toBe(-1);
    expect(back[3]).toBeCloseTo(0.5, 3);
    expect(back[4]).toBeCloseTo(1, 3); // clipped
    expect(back[5]).toBe(-1);
  });

  it("ignores a trailing odd byte", () => {
    expect(pcm16ToFloat(new Uint8Array([0, 0, 1])).length).toBe(1);
  });

  it("resamples 16 kHz to 24 kHz and a 48 kHz microphone down to 16 kHz", () => {
    const tone = new Float32Array(1600).map((_, index) => Math.sin(index / 10));
    expect(resample(tone, 16000, 24000).length).toBe(2400);
    expect(resample(new Float32Array(4800), 48000, 16000).length).toBe(1600);
    expect(resample(tone, 16000, 16000)).toBe(tone);
  });

  it("measures loudness from silence to loud", () => {
    expect(level(new Float32Array(160))).toBe(0);
    expect(level(new Float32Array(160).fill(0.5))).toBe(1);
  });

  it("reports chunk timing and the data rate a speech service would receive", () => {
    const stats = new ChunkStats();
    [0, 100, 200, 450].forEach(at => stats.add(1600, 16000, 3200, at));
    expect(stats.summary()).toEqual({ chunks: 4, sampleRate: 16000, averageGapMs: 150, longestGapMs: 250, bytesPerSecond: 28444, seconds: 0.5 });
  });

  it("decodes the speech service's base64 audio, with or without padding", () => {
    expect(Array.from(decodeBase64("AAD/fwCA"))).toEqual([0x00, 0x00, 0xff, 0x7f, 0x00, 0x80]);
    expect(Array.from(decodeBase64("TWFu"))).toEqual([77, 97, 110]);
    expect(Array.from(decodeBase64("TWE="))).toEqual([77, 97]);
    expect(Array.from(decodeBase64("TQ=="))).toEqual([77]);
    expect(Array.from(decodeBase64("TW\nFu"))).toEqual([77, 97, 110]);
    expect(decodeBase64("").length).toBe(0);
    const bytes = new Uint8Array(256).map((_, index) => index);
    expect(Array.from(decodeBase64(Buffer.from(bytes).toString("base64")))).toEqual(Array.from(bytes));
  });
});
