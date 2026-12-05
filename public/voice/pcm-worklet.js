/*
 * EstateOS Copilot voice mode: microphone capture for Deepgram Flux.
 * Downsamples the AudioContext's input (usually 48 kHz) to 16 kHz mono and
 * posts 16-bit little-endian PCM in ~80 ms chunks to the main thread.
 * Its output is silence; it is connected only so the browser keeps running it.
 */
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = (options && options.processorOptions && options.processorOptions.targetRate) || 16000;
    this.ratio = sampleRate / this.targetRate;
    this.chunkSamples = Math.round(this.targetRate * 0.08);
    this.chunk = new Int16Array(this.chunkSamples);
    this.filled = 0;
    this.position = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    // Average the input samples that fall into each output sample (a simple low-pass before decimation).
    while (this.position < channel.length) {
      const from = Math.floor(this.position);
      const to = Math.min(channel.length, Math.floor(this.position + this.ratio));
      let sum = 0;
      let count = 0;
      for (let i = from; i < Math.max(to, from + 1) && i < channel.length; i++) { sum += channel[i]; count++; }
      const value = Math.max(-1, Math.min(1, count ? sum / count : 0));
      this.chunk[this.filled++] = value < 0 ? value * 0x8000 : value * 0x7fff;
      if (this.filled === this.chunkSamples) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
        this.chunk = new Int16Array(this.chunkSamples);
        this.filled = 0;
      }
      this.position += this.ratio;
    }
    this.position -= channel.length;
    return true;
  }
}

registerProcessor("estateos-pcm-capture", PcmCaptureProcessor);
