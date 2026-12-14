import { radius, spacing } from "@estateos/shared/tokens";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import type { AudioContext as AudioContextType, AudioRecorder as AudioRecorderType } from "react-native-audio-api";

import { Button } from "@/design/button";
import { GlassSurface } from "@/design/glass";
import { Icon } from "@/design/icon";
import { EmptyState } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { audioApi } from "@/features/voice/audio";
import { ChunkStats, floatToPcm16, level, pcm16ToFloat, resample } from "@/features/voice/pcm";

/** What Deepgram's Flux socket expects, and what ElevenLabs sends back (src/modules/ai/voice/config.ts). */
const MIC_RATE = 16_000;
const SPEECH_RATE = 24_000;
const CHUNK_FRAMES = 1_600; // 100 ms at 16 kHz
const MAX_SECONDS = 10;

type Phase = "idle" | "recording" | "recorded" | "playing" | "played";

/**
 * Developer voice check (the M6 voice spike): proves the phone side of Copilot voice mode without
 * the paid speech services. It records the microphone the way voice mode would stream it to
 * Deepgram (16 kHz, 16-bit PCM, 100 ms chunks, echo cancellation on) and plays it back the way
 * ElevenLabs speech would arrive (24 kHz chunks through a streaming queue), and shows the numbers
 * that decide whether live voice is workable on this phone. Nothing leaves the phone.
 */
export default function VoiceCheckScreen() {
  const api = audioApi();
  if (!api) {
    return <EmptyState icon="update" title="Update the app" message="The voice check needs the newest development build, which includes the phone's audio engine." />;
  }
  return <VoiceCheck api={api} />;
}

function VoiceCheck({ api }: { api: NonNullable<ReturnType<typeof audioApi>> }) {
  const { colors, tiles } = useTheme();
  const [phase, setPhase] = useState<Phase>("idle");
  const [meter, setMeter] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [mic, setMic] = useState<ReturnType<ChunkStats["summary"]> | null>(null);
  const [playback, setPlayback] = useState<{ chunks: number; expectedSeconds: number; tookSeconds: number | null } | null>(null);
  const recorder = useRef<AudioRecorderType | null>(null);
  const context = useRef<AudioContextType | null>(null);
  const chunks = useRef<Uint8Array[]>([]);
  const stats = useRef(new ChunkStats());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preferred = api.AudioManager.getDevicePreferredSampleRate();

  // Release the microphone and speaker if the screen closes mid-check.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    recorder.current?.clearOnAudioReady();
    void recorder.current?.stop().catch(() => undefined);
    void context.current?.close().catch(() => undefined);
    void api.AudioManager.setAudioSessionActivity(false).catch(() => undefined);
  }, [api]);

  async function startRecording() {
    setError(null);
    setMic(null);
    setPlayback(null);
    const permission = await api.AudioManager.requestRecordingPermissions();
    if (permission !== "Granted") {
      setError("Microphone access is off for EstateOS. Turn it on in the phone's Settings, then try again.");
      return;
    }
    // A two-way voice session: speaker by default, and the platform's echo cancellation.
    api.AudioManager.setSystemOptions({ ios: { category: "playAndRecord", mode: "voiceChat", options: ["defaultToSpeaker"] } });
    await api.AudioManager.setAudioSessionActivity(true);

    chunks.current = [];
    stats.current = new ChunkStats();
    const next = new api.AudioRecorder({ androidInputPreset: "voiceCommunication", iosVoiceProcessing: true });
    next.onError(({ message }) => setError(`The microphone reported: ${message}`));
    next.onAudioReady({ sampleRate: MIC_RATE, bufferLength: CHUNK_FRAMES, channelCount: 1 }, ({ buffer, numFrames }) => {
      const raw = buffer.getChannelData(0).slice(0, numFrames);
      // The hardware may not honour 16 kHz; voice mode would resample before sending.
      const samples = buffer.sampleRate === MIC_RATE ? raw : resample(raw, buffer.sampleRate, MIC_RATE);
      const bytes = floatToPcm16(samples);
      chunks.current.push(bytes);
      stats.current.add(numFrames, buffer.sampleRate, bytes.byteLength, Date.now());
      setMeter(level(samples));
    });
    const started = await next.start();
    if (started.status !== "success") {
      setError("The microphone could not start. Close other apps using it and try again.");
      next.clearOnAudioReady();
      return;
    }
    recorder.current = next;
    setPhase("recording");
    timer.current = setTimeout(() => { void stopRecording(); }, MAX_SECONDS * 1000);
  }

  async function stopRecording() {
    if (timer.current) clearTimeout(timer.current);
    const current = recorder.current;
    recorder.current = null;
    if (!current) return;
    current.clearOnAudioReady();
    await current.stop().catch(() => undefined);
    setMeter(0);
    setMic(stats.current.summary());
    setPhase("recorded");
  }

  async function playBack() {
    setError(null);
    await context.current?.close().catch(() => undefined);
    const ctx = new api.AudioContext({ sampleRate: SPEECH_RATE });
    context.current = ctx;
    const queue = ctx.createBufferQueueSource();
    queue.connect(ctx.destination);
    // Each 100 ms chunk is queued as it would arrive from the speech service.
    for (const chunk of chunks.current) {
      const samples = new Float32Array(resample(pcm16ToFloat(chunk), MIC_RATE, SPEECH_RATE));
      const buffer = ctx.createBuffer(1, samples.length, SPEECH_RATE);
      buffer.copyToChannel(samples, 0);
      queue.enqueueBuffer(buffer);
    }
    const expectedSeconds = Math.round((chunks.current.length * CHUNK_FRAMES * 10) / MIC_RATE) / 10;
    const began = Date.now();
    setPlayback({ chunks: chunks.current.length, expectedSeconds, tookSeconds: null });
    queue.onbufferended = ({ isLastBufferInQueue }) => {
      if (!isLastBufferInQueue) return;
      setPlayback({ chunks: chunks.current.length, expectedSeconds, tookSeconds: Math.round((Date.now() - began) / 100) / 10 });
      setPhase("played");
    };
    queue.start();
    setPhase("playing");
  }

  const micOk = mic ? mic.chunks > 0 && mic.longestGapMs < 400 : null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text tone="muted">
        Checks the phone side of Copilot voice mode. Speak for a few seconds, then play it back. Nothing leaves this phone; the speech services are not used.
      </Text>

      <GlassSurface weight="strong" style={styles.panel}>
        <Text variant="footnote" weight="700" tone="muted">1. Microphone (as sent to speech-to-text)</Text>
        <View style={[styles.meterTrack, { backgroundColor: colors.muted }]} accessible accessibilityLabel={`Microphone level ${Math.round(meter * 100)} percent`}>
          <View style={[styles.meterFill, { width: `${Math.round(meter * 100)}%`, backgroundColor: colors.primary }]} />
        </View>
        {phase === "recording"
          ? <Button title="Stop" variant="secondary" icon="stop" onPress={() => { void stopRecording(); }} />
          : <Button title={mic ? "Record again" : "Start microphone"} icon="sparkles" disabled={phase === "playing"} onPress={() => { void startRecording(); }} />}
        <Text variant="caption" tone="muted">{`Up to ${MAX_SECONDS} seconds. The phone prefers ${preferred.toLocaleString("en-US")} Hz.`}</Text>
      </GlassSurface>

      {mic ? (
        <GlassSurface weight="strong" style={styles.panel}>
          <Text variant="footnote" weight="700" tone="muted">Microphone results</Text>
          <Fact label="Sample rate delivered" value={`${mic.sampleRate.toLocaleString("en-US")} Hz${mic.sampleRate === MIC_RATE ? "" : " (resampled to 16,000)"}`} />
          <Fact label="Chunks" value={`${mic.chunks} over ${mic.seconds} s`} />
          <Fact label="Time between chunks" value={`${mic.averageGapMs} ms on average, ${mic.longestGapMs} ms at most`} />
          <Fact label="Data rate" value={`${mic.bytesPerSecond.toLocaleString("en-US")} bytes/s (32,000 expected)`} />
          <Verdict ok={micOk} good="Steady enough to stream to speech-to-text." bad="Chunks arrive unevenly; live transcription could lag on this phone." />
        </GlassSurface>
      ) : null}

      {mic && mic.chunks ? (
        <GlassSurface weight="strong" style={styles.panel}>
          <Text variant="footnote" weight="700" tone="muted">2. Playback (as spoken answers would stream)</Text>
          <Button title={phase === "playing" ? "Playing…" : "Play back at 24 kHz"} icon="play" disabled={phase === "playing" || phase === "recording"} onPress={() => { void playBack(); }} />
          {playback ? (
            <>
              <Fact label="Chunks queued" value={String(playback.chunks)} />
              <Fact label="Length" value={`${playback.expectedSeconds} s expected${playback.tookSeconds !== null ? `, played in ${playback.tookSeconds} s` : ""}`} />
              {playback.tookSeconds !== null ? (
                <Verdict ok={playback.tookSeconds <= playback.expectedSeconds + 0.6} good="Smooth: queued chunks played back to back." bad="Playback stretched out; there were gaps between chunks." />
              ) : null}
            </>
          ) : null}
        </GlassSurface>
      ) : null}

      {error ? (
        <View style={[styles.error, { backgroundColor: tiles.rose.bg }]} accessibilityRole="alert">
          <Icon name="warning" size={16} color={tiles.rose.fg} />
          <Text variant="footnote" style={[styles.flex, { color: tiles.rose.fg }]}>{error}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="footnote" tone="muted" style={styles.flex}>{label}</Text>
      <Text variant="footnote" weight="700" style={styles.value}>{value}</Text>
    </View>
  );
}

function Verdict({ ok, good, bad }: { ok: boolean | null; good: string; bad: string }) {
  const { tiles } = useTheme();
  if (ok === null) return null;
  const tone = ok ? tiles.green : tiles.amber;
  return (
    <View style={[styles.verdict, { backgroundColor: tone.bg }]}>
      <Icon name={ok ? "checkCircle" : "warning"} size={16} color={tone.fg} />
      <Text variant="footnote" weight="600" style={[styles.flex, { color: tone.fg }]}>{ok ? good : bad}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing[4], gap: spacing[4], paddingBottom: spacing[12] },
  panel: { padding: spacing[4], gap: spacing[3] },
  meterTrack: { height: 10, borderRadius: 5, overflow: "hidden" },
  meterFill: { height: 10, borderRadius: 5 },
  fact: { flexDirection: "row", gap: spacing[3] },
  value: { flexShrink: 1, textAlign: "right" },
  flex: { flex: 1 },
  verdict: { flexDirection: "row", gap: spacing[2], alignItems: "center", padding: spacing[3], borderRadius: radius.md },
  error: { flexDirection: "row", gap: spacing[2], alignItems: "flex-start", padding: spacing[3], borderRadius: radius.md },
});
