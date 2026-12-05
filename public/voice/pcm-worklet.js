/*
 * EstateOS Copilot voice mode: microphone capture for Deepgram Flux.
 * Resamples the AudioContext's input (usually 48 or 44.1 kHz) to 16 kHz mono
 * and posts 16-bit little-endian PCM in ~80 ms chunks to the main thread.
 *
 * Before resampling, a windowed-sinc low-pass filter (Blackman window, cut-off
 * just under 8 kHz) removes everything 16 kHz audio cannot hold, so "s", "f"
 * and "th" sounds are not folded back as noise into the speech band. Output
 * samples between input samples are linearly interpolated from the filtered
 * signal. Its own output is silence; it is connected only so the browser keeps
 * running it.
 */
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = (options && options.processorOptions && options.processorOptions.targetRate) || 16000;
    this.step = sampleRate / this.targetRate; // input samples per output sample
    // Filter taps: wider for larger ratios. Cut-off 7.2 kHz (0.45 of the 16 kHz rate), relative to the input rate.
    this.half = this.step > 1 ? Math.ceil(8 * this.step) : 0;
    const size = 2 * this.half + 1;
    const cutoff = (0.45 * this.targetRate) / sampleRate;
    this.kernel = new Float32Array(size);
    let sum = 0;
    for (let k = 0; k < size; k++) {
      const n = k - this.half;
      const sinc = n === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * n) / (Math.PI * n);
      const window = size > 1 ? 0.42 - 0.5 * Math.cos((2 * Math.PI * k) / (size - 1)) + 0.08 * Math.cos((4 * Math.PI * k) / (size - 1)) : 1;
      this.kernel[k] = sinc * window;
      sum += this.kernel[k];
    }
    for (let k = 0; k < size; k++) this.kernel[k] /= sum;

    this.tail = new Float32Array(0); // unprocessed input kept between blocks
    this.base = 0; // absolute index of tail[0] in the input stream
    this.next = 0; // absolute input position of the next output sample
    this.chunkSamples = Math.round(this.targetRate * 0.08);
    this.chunk = new Int16Array(this.chunkSamples);
    this.filled = 0;
  }

  /** The low-pass filtered input at absolute index i (samples before the stream start count as silence). */
  filtered(data, i) {
    let acc = 0;
    const start = i - this.half - this.base;
    for (let k = 0; k < this.kernel.length; k++) {
      const index = start + k;
      if (index >= 0) acc += this.kernel[k] * data[index];
    }
    return acc;
  }

  push(value) {
    const clamped = Math.max(-1, Math.min(1, value));
    this.chunk[this.filled++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    if (this.filled === this.chunkSamples) {
      this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
      this.chunk = new Int16Array(this.chunkSamples);
      this.filled = 0;
    }
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    const data = new Float32Array(this.tail.length + channel.length);
    data.set(this.tail);
    data.set(channel, this.tail.length);
    const end = this.base + data.length; // one past the last available absolute index

    // An output sample needs the filter window around both neighbouring input samples.
    while (Math.floor(this.next) + 1 + this.half < end) {
      const i = Math.floor(this.next);
      const fraction = this.next - i;
      const a = this.filtered(data, i);
      const value = fraction ? a + (this.filtered(data, i + 1) - a) * fraction : a;
      this.push(value);
      this.next += this.step;
    }

    // Keep only what the next block still needs.
    const keepFrom = Math.max(this.base, Math.floor(this.next) - this.half);
    this.tail = data.slice(keepFrom - this.base);
    this.base = keepFrom;
    return true;
  }
}

registerProcessor("estateos-pcm-capture", PcmCaptureProcessor);
