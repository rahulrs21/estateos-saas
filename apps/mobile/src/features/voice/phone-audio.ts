import type * as AudioApi from "react-native-audio-api";

import { floatToPcm16, level, resample } from "./pcm";
import { VoiceError, type Microphone, type Speaker } from "./voice-engine";

/*
 * The phone's microphone and speaker for voice mode (react-native-audio-api), in the formats the
 * speech services use: 16 kHz, 16-bit mono PCM in 100 ms chunks to Deepgram, as the voice check
 * measured, and ElevenLabs' 24 kHz PCM scheduled back to back, the way the web plays it.
 */

type Api = typeof AudioApi;

export const MIC_RATE = 16_000;
export const SPEECH_RATE = 24_000;
const CHUNK_FRAMES = 1_600; // 100 ms at 16 kHz

function createMicrophone(api: Api): Microphone {
  // voiceCommunication / voice processing: the phone's own echo cancellation keeps the Copilot's voice out.
  const recorder = new api.AudioRecorder({ androidInputPreset: "voiceCommunication", iosVoiceProcessing: true });
  let muted = false;
  let current = 0;
  return {
    async start(onChunk) {
      recorder.onAudioReady({ sampleRate: MIC_RATE, bufferLength: CHUNK_FRAMES, channelCount: 1 }, ({ buffer, numFrames }) => {
        const raw = buffer.getChannelData(0).slice(0, numFrames);
        // The hardware may not honour 16 kHz.
        const samples = buffer.sampleRate === MIC_RATE ? raw : resample(raw, buffer.sampleRate, MIC_RATE);
        current = muted ? 0 : level(samples);
        onChunk(floatToPcm16(muted ? new Float32Array(samples.length) : samples));
      });
      const started = await recorder.start();
      if (started.status !== "success") {
        recorder.clearOnAudioReady();
        throw new VoiceError("The microphone could not start. Close other apps using it and try again.");
      }
    },
    stop() {
      recorder.clearOnAudioReady();
      void recorder.stop().catch(() => undefined);
      current = 0;
    },
    setMuted(next) { muted = next; },
    level: () => current,
  };
}

function createSpeaker(api: Api): Speaker {
  const ctx = new api.AudioContext({ sampleRate: SPEECH_RATE });
  void ctx.resume().catch(() => undefined);
  const output = ctx.createGain();
  output.connect(ctx.destination);
  const sources = new Set<ReturnType<typeof ctx.createBufferSource>>();
  let playhead = 0;
  let levels: { start: number; end: number; level: number }[] = [];

  function stop() {
    for (const source of sources) { try { source.stop(); } catch { /* not started */ } }
    sources.clear();
    playhead = 0;
    levels = [];
  }

  return {
    play(samples) {
      const buffer = ctx.createBuffer(1, samples.length, SPEECH_RATE);
      buffer.copyToChannel(samples, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(output);
      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.05, playhead);
      source.start(startAt);
      playhead = startAt + buffer.duration;
      sources.add(source);
      source.onended = () => { sources.delete(source); };
      levels = levels.filter(entry => entry.end > now);
      levels.push({ start: startAt, end: playhead, level: level(samples) });
      return startAt - now;
    },
    remaining: () => Math.max(0, playhead - ctx.currentTime),
    stop,
    level() {
      const now = ctx.currentTime;
      return levels.find(entry => entry.start <= now && now < entry.end)?.level ?? 0;
    },
    close() {
      stop();
      void ctx.close().catch(() => undefined);
    },
  };
}

/** Asks for the microphone, opens a two-way audio session, and returns the microphone and speaker. */
export async function openPhoneAudio(api: Api) {
  const permission = await api.AudioManager.requestRecordingPermissions();
  if (permission !== "Granted") throw new VoiceError("Microphone access is off for EstateOS. Turn it on in the phone's Settings, then try again.");
  // A two-way voice session: loudspeaker by default, and the platform's echo cancellation.
  api.AudioManager.setSystemOptions({ ios: { category: "playAndRecord", mode: "voiceChat", options: ["defaultToSpeaker"] } });
  await api.AudioManager.setAudioSessionActivity(true);
  return {
    microphone: createMicrophone(api),
    speaker: createSpeaker(api),
    release: () => { void api.AudioManager.setAudioSessionActivity(false).catch(() => undefined); },
  };
}
