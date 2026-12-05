/**
 * Measures loudness (0..1) from any Web Audio node: the mic while the user talks,
 * or the text-to-speech playback while the Copilot answers.
 */
export function createLevelMeter(ctx: AudioContext, source: AudioNode) {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);

  const buf = new Float32Array(analyser.fftSize);
  let smoothed = 0;

  const getLevel = () => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    // Speech RMS rarely passes ~0.2, so scale it up and gate out room noise.
    const raw = Math.min(1, Math.max(0, (rms - 0.01) * 5));
    // Rise fast, fall slowly, so the orb jumps with syllables but doesn't flicker.
    smoothed += (raw - smoothed) * (raw > smoothed ? 0.5 : 0.12);
    return smoothed;
  };

  return {
    getLevel,
    disconnect: () => {
      try {
        source.disconnect(analyser);
      } catch {
        /* already disconnected */
      }
    },
  };
}

/** Level meter for playback through an <audio> element (e.g. streamed text-to-speech). */
export function createPlaybackMeter(ctx: AudioContext, audio: HTMLAudioElement) {
  const source = ctx.createMediaElementSource(audio);
  source.connect(ctx.destination); // keep it audible
  return createLevelMeter(ctx, source);
}
