"use client";

import { CopilotRequestError, getVoiceToken, streamCopilotChat } from "../client";
import type { ChatStreamEvent } from "../protocol";
import type { RecordCard } from "../tools/cards";
import { deepgramFluxUrl, elevenLabsStreamUrl } from "./config";
import { createLevelMeter } from "./levelMeter";
import { speechText, takeSentences } from "./sentences";
import { cleanTranscript, isBargeIn, isQuestion, microphoneErrorMessage, nextVoiceState, VOICE_LIMITS, type VoiceEvent } from "./voice-state";
import type { VoiceState } from "./VoiceOrb";

/*
 * Copilot voice mode, outside React so every socket, timer and audio node has
 * one owner and end() can release all of them.
 *
 *   mic → AudioWorklet (16 kHz PCM) → Deepgram Flux (detects end of turn)
 *     → POST /api/ai/chat with mode "voice" (same tools, permissions and allowance as typing)
 *     → answer cut into sentences → ElevenLabs Flash stream-input (raw 24 kHz PCM)
 *     → Web Audio playback (works on iPhone Safari, where streamed MP3 in <audio> does not)
 *
 * The browser only ever holds short-lived provider tokens from /api/voice/*.
 */

const PLAYBACK_RATE = 24_000;
const TTS_TOKEN_MAX_AGE_MS = 10 * 60_000;
const CONNECT_FAILED = "Voice mode could not connect. Try again in a moment.";
const DROPPED = "The voice connection dropped. Tap the orb to start again.";

class VoiceError extends Error {}

/** The page context, updated by the hook whenever it changes. */
export interface VoiceContext {
  organizationId: string;
  conversationId: string | null;
  /** A voice exchange was saved to this conversation (refresh history and the allowance counter). */
  onTurnSaved: (conversationId: string) => void;
}

export interface VoiceCallbacks {
  onState: (state: VoiceState) => void;
  onCaption: (caption: string) => void;
  onNotice: (message: string | null) => void;
  onCards: (cards: RecordCard[]) => void;
  onMuted: (muted: boolean) => void;
}

interface TtsToken { token: string; voiceId: string; modelId: string }

interface Turn {
  chat: AbortController;
  /** Fetched while the user was talking; the socket opens only when the first sentence is ready. */
  ttsToken: Promise<TtsToken>;
  tts: WebSocket | null;
  ttsOpening: boolean;
  pending: string[];
  textBuffer: string;
  carry: Uint8Array | null;
  sources: Set<AudioBufferSourceNode>;
  timers: Set<number>;
  playhead: number;
  spoken: string;
  heardAudio: boolean;
  chatDone: boolean;
  ttsFinal: boolean;
  /** Speak this turn's message, then end the session (monthly allowance used up). */
  endAfter: string | null;
  /** The question as heard. */
  question: string;
  /**
   * False while the answer was started early (Flux EagerEndOfTurn): its events are held, unseen and unspoken,
   * until EndOfTurn confirms the same words, or the draft is dropped if the speaker carries on (TurnResumed).
   */
  confirmed: boolean;
  held: ChatStreamEvent[];
  pendingError: unknown;
}

interface Session {
  ctx: AudioContext;
  closed: boolean;
  stream: MediaStream | null;
  micSource: MediaStreamAudioSourceNode | null;
  worklet: AudioWorkletNode | null;
  sink: GainNode | null;
  playback: GainNode;
  micMeter: ReturnType<typeof createLevelMeter> | null;
  playbackMeter: ReturnType<typeof createLevelMeter>;
  stt: WebSocket | null;
  turn: Turn | null;
  nextTts: {at: number; token: Promise<TtsToken>} | null;
  silenceTimer: number | null;
  sessionTimer: number | null;
  /** Flux turns heard while the Copilot was answering that were not accepted as interruptions (echo, coughs). */
  blockedTurn: number;
  transcript: string;
  muted: boolean;
}

function decodeBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** The sentence being spoken now: the unfinished tail, or else the last finished sentence. */
function currentSentence(spoken: string) {
  const {sentences, rest} = takeSentences(spoken);
  return rest.trim() || sentences[sentences.length - 1] || "";
}

export function createVoiceEngine(callbacks: VoiceCallbacks) {
  let state: VoiceState = "idle";
  let session: Session | null = null;
  let context: VoiceContext = {organizationId: "", conversationId: null, onTurnSaved: () => undefined};

  const dispatch = (event: VoiceEvent) => {
    const next = nextVoiceState(state, event);
    if (next !== state) { state = next; callbacks.onState(next); }
  };

  // --- Timers -----------------------------------------------------------------

  function clearSilence(current: Session) {
    if (current.silenceTimer !== null) window.clearTimeout(current.silenceTimer);
    current.silenceTimer = null;
  }
  function armSilence(current: Session) {
    clearSilence(current);
    current.silenceTimer = window.setTimeout(() => {
      if (session === current && state === "listening") end("Voice mode ended after a minute of silence. Tap the orb to start again.");
    }, VOICE_LIMITS.silenceMs);
  }

  // --- Text to speech ---------------------------------------------------------

  function fetchTtsToken(): {at: number; token: Promise<TtsToken>} {
    const token = getVoiceToken<TtsToken>("tts", context.organizationId);
    token.catch(() => undefined); // handled where it is used
    return {at: Date.now(), token};
  }
  /** Uses the token fetched while the user was talking and fetches the next one. */
  function takeTtsToken(current: Session) {
    const ready = current.nextTts && Date.now() - current.nextTts.at < TTS_TOKEN_MAX_AGE_MS ? current.nextTts : fetchTtsToken();
    current.nextTts = fetchTtsToken();
    return ready.token;
  }

  function sendTts(turn: Turn, message: Record<string, unknown>) {
    if (turn.tts?.readyState === WebSocket.OPEN) turn.tts.send(JSON.stringify(message));
  }

  function queueSpeech(turn: Turn, sentence: string) {
    const text = speechText(sentence);
    if (!text) return;
    if (turn.tts?.readyState === WebSocket.OPEN) { sendTts(turn, {text: `${text} `, flush: true}); return; }
    turn.pending.push(text);
    const current = session;
    if (current && !turn.tts && !turn.ttsOpening) { turn.ttsOpening = true; void openTts(current, turn); }
  }

  function closeTtsInput(turn: Turn) {
    turn.chatDone = true;
    // Nothing was ever spoken (an empty answer after cleanup): there is no socket to wait for.
    if (!turn.tts && !turn.ttsOpening) turn.ttsFinal = true;
    sendTts(turn, {text: ""});
    maybeFinish(turn);
  }

  async function openTts(current: Session, turn: Turn) {
    let token: TtsToken;
    try { token = await turn.ttsToken; } catch (error) {
      if (current.turn === turn) answerFailed(current, turn, error instanceof CopilotRequestError ? error.message : CONNECT_FAILED);
      return;
    }
    if (current.turn !== turn || current.closed) return;
    const socket = new WebSocket(elevenLabsStreamUrl(token.voiceId, token.token));
    turn.tts = socket;
    socket.onopen = () => {
      if (current.turn !== turn) { socket.close(); return; }
      socket.send(JSON.stringify({text: " "}));
      for (const text of turn.pending.splice(0)) socket.send(JSON.stringify({text: `${text} `, flush: true}));
      if (turn.chatDone) socket.send(JSON.stringify({text: ""}));
    };
    socket.onmessage = event => {
      if (current.turn !== turn) return;
      let message: {audio?: string | null; isFinal?: boolean | null; error?: string; normalizedAlignment?: {chars?: string[]} | null};
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message.error) { answerFailed(current, turn, "The spoken answer could not be played. The full answer is in the chat."); return; }
      if (message.audio) play(current, turn, message.audio, message.normalizedAlignment?.chars?.join("") ?? "");
      if (message.isFinal) { turn.ttsFinal = true; maybeFinish(turn); }
    };
    socket.onclose = event => {
      if (current.turn !== turn || turn.ttsFinal) return;
      // A clean close after all text was sent means the answer is complete.
      if (turn.chatDone && event.code === 1000) { turn.ttsFinal = true; maybeFinish(turn); return; }
      answerFailed(current, turn, "The spoken answer was cut off. The full answer is in the chat.");
    };
  }

  function play(current: Session, turn: Turn, base64: string, chars: string) {
    let bytes = decodeBase64(base64);
    if (turn.carry) { const joined = new Uint8Array(turn.carry.length + bytes.length); joined.set(turn.carry); joined.set(bytes, turn.carry.length); bytes = joined; turn.carry = null; }
    if (bytes.length % 2) { turn.carry = bytes.slice(-1); bytes = bytes.slice(0, -1); }
    const samples = bytes.length / 2;
    if (!samples) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const floats = new Float32Array(samples);
    for (let index = 0; index < samples; index += 1) floats[index] = view.getInt16(index * 2, true) / 0x8000;
    const buffer = current.ctx.createBuffer(1, samples, PLAYBACK_RATE);
    buffer.copyToChannel(floats, 0);
    const source = current.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(current.playback);
    const startAt = Math.max(current.ctx.currentTime + 0.03, turn.playhead);
    source.start(startAt);
    turn.playhead = startAt + buffer.duration;
    turn.sources.add(source);
    source.onended = () => { turn.sources.delete(source); };
    if (!turn.heardAudio) { turn.heardAudio = true; dispatch("FIRST_AUDIO"); }
    if (chars) {
      const timer = window.setTimeout(() => {
        turn.timers.delete(timer);
        if (current.turn !== turn) return;
        turn.spoken += chars;
        callbacks.onCaption(currentSentence(turn.spoken));
      }, Math.max(0, (startAt - current.ctx.currentTime) * 1000));
      turn.timers.add(timer);
    }
  }

  function maybeFinish(turn: Turn) {
    const current = session;
    if (!current || current.turn !== turn || !turn.chatDone || !turn.ttsFinal) return;
    const wait = Math.max(0, (turn.playhead - current.ctx.currentTime) * 1000) + 60;
    const timer = window.setTimeout(() => {
      if (current.turn !== turn) return;
      stopTurn(turn);
      current.turn = null;
      if (turn.endAfter) { end(turn.endAfter); return; }
      dispatch(turn.heardAudio ? "PLAYBACK_DONE" : "ANSWER_FAILED");
      callbacks.onCaption("");
      armSilence(current);
    }, wait);
    turn.timers.add(timer);
  }

  // --- Turns ------------------------------------------------------------------

  function stopTurn(turn: Turn) {
    turn.chat.abort();
    for (const timer of turn.timers) window.clearTimeout(timer);
    turn.timers.clear();
    for (const source of turn.sources) { try { source.stop(); } catch { /* not started */ } }
    turn.sources.clear();
    if (turn.tts && turn.tts.readyState <= WebSocket.OPEN) { try { turn.tts.close(); } catch { /* closing */ } }
  }

  function answerFailed(current: Session, turn: Turn, message: string) {
    if (current.turn !== turn) return;
    stopTurn(turn);
    current.turn = null;
    dispatch("ANSWER_FAILED");
    callbacks.onCaption("");
    callbacks.onNotice(message);
    armSilence(current);
  }

  function onChatEvent(current: Session, turn: Turn, event: ChatStreamEvent) {
    if (current.turn !== turn) return;
    if (!turn.confirmed) { turn.held.push(event); return; }
    if (event.type === "text") {
      turn.textBuffer += event.text;
      const {sentences, rest} = takeSentences(turn.textBuffer);
      turn.textBuffer = rest;
      for (const sentence of sentences) queueSpeech(turn, sentence);
    } else if (event.type === "cards") {
      callbacks.onCards(event.cards);
    } else if (event.type === "done") {
      queueSpeech(turn, turn.textBuffer);
      turn.textBuffer = "";
      // Later turns in this session continue the same conversation.
      context = {...context, conversationId: event.conversationId};
      context.onTurnSaved(event.conversationId);
      closeTtsInput(turn);
    } else if (event.type === "error") {
      answerFailed(current, turn, event.message);
    }
  }

  /** Reports a failed chat request for a confirmed turn (the monthly allowance case is spoken, then ends the session). */
  function chatFailed(current: Session, turn: Turn, error: unknown) {
    if (current.turn !== turn) return;
    if (error instanceof CopilotRequestError && error.code === "AI_QUOTA_EXCEEDED") {
      // Say it once, then end: no more questions can be answered this month.
      turn.endAfter = error.message;
      callbacks.onCaption(error.message);
      queueSpeech(turn, error.message);
      closeTtsInput(turn);
      return;
    }
    answerFailed(current, turn, error instanceof CopilotRequestError ? error.message : "The Copilot could not answer. Try again.");
  }

  /** The question is final: show it, open the speech socket straight away and release anything the early answer already produced. */
  function confirm(current: Session, turn: Turn) {
    if (turn.confirmed || current.turn !== turn) return;
    turn.confirmed = true;
    dispatch("END_OF_TURN");
    clearSilence(current);
    callbacks.onCaption(turn.question);
    callbacks.onCards([]);
    callbacks.onNotice(null);
    // Connect text-to-speech now rather than when the first sentence is ready, so the handshake is already done.
    if (!turn.tts && !turn.ttsOpening) { turn.ttsOpening = true; void openTts(current, turn); }
    for (const event of turn.held.splice(0)) {
      if (current.turn !== turn) return;
      onChatEvent(current, turn, event);
    }
    if (turn.pendingError !== null && current.turn === turn) chatFailed(current, turn, turn.pendingError);
  }

  /** Starts answering `text`. An early (speculative) answer stays silent until confirm(). */
  async function submit(current: Session, text: string, speculative = false) {
    const turn: Turn = {chat: new AbortController(), ttsToken: takeTtsToken(current), tts: null, ttsOpening: false, pending: [], textBuffer: "", carry: null, sources: new Set(), timers: new Set(),
      playhead: 0, spoken: "", heardAudio: false, chatDone: false, ttsFinal: false, endAfter: null, question: text, confirmed: false, held: [], pendingError: null};
    current.turn = turn;
    if (!speculative) confirm(current, turn);
    try {
      await streamCopilotChat({message: text, conversationId: context.conversationId, organizationId: context.organizationId,
        signal: turn.chat.signal, mode: "voice", onEvent: event => onChatEvent(current, turn, event)});
    } catch (error) {
      if (current.turn !== turn) return; // interrupted, dropped or ended
      if (!turn.confirmed) { turn.pendingError = error ?? new Error("The Copilot could not answer."); return; }
      chatFailed(current, turn, error);
    }
  }

  /** Stop the answer now (playback, speech generation and Claude's stream) and listen again. */
  function interrupt() {
    const current = session;
    const turn = current?.turn;
    if (!current || !turn) return;
    stopTurn(turn);
    current.turn = null;
    dispatch("INTERRUPT");
    callbacks.onCaption("");
    armSilence(current);
  }

  // --- Speech to text ---------------------------------------------------------

  function onSttMessage(current: Session, raw: unknown) {
    let message: {type?: string; event?: string; transcript?: string; turn_index?: number};
    try { message = JSON.parse(String(raw)); } catch { return; }
    if (message.type === "Error") { end("Speech recognition stopped. Tap the orb to start again."); return; }
    if (message.type !== "TurnInfo") return;
    const transcript = typeof message.transcript === "string" ? message.transcript.trim() : "";
    const turnIndex = typeof message.turn_index === "number" ? message.turn_index : -1;

    if (state === "thinking" || state === "speaking") {
      if (!isBargeIn(state, transcript)) { current.blockedTurn = Math.max(current.blockedTurn, turnIndex); return; }
      current.blockedTurn = Math.min(current.blockedTurn, turnIndex - 1);
      interrupt();
    }
    if (state !== "listening" || turnIndex <= current.blockedTurn) return;
    current.transcript = transcript;
    if (isQuestion(transcript)) { armSilence(current); callbacks.onCaption(transcript); callbacks.onNotice(null); }
    const draft = current.turn && !current.turn.confirmed ? current.turn : null;
    if (message.event === "TurnResumed" && draft) {
      // The speaker carried on after a pause: drop the early answer (nothing of it was shown or spoken).
      stopTurn(draft);
      current.turn = null;
    }
    if (message.event === "EagerEndOfTurn") {
      // Probably the end of the question: start answering now, silently, to save time if EndOfTurn confirms it.
      const question = cleanTranscript(transcript);
      if (isQuestion(question) && !current.turn) void submit(current, question, true);
    }
    if (message.event === "EndOfTurn") {
      current.transcript = "";
      // Silence or noise read as "." never reaches the Copilot (or the monthly allowance).
      const question = cleanTranscript(transcript);
      if (draft && draft.question === question) { confirm(current, draft); return; }
      if (draft) { stopTurn(draft); current.turn = null; }
      if (isQuestion(question)) void submit(current, question);
      else callbacks.onCaption("");
    }
  }

  // --- Session ----------------------------------------------------------------

  function teardown(current: Session) {
    current.closed = true;
    if (current.turn) { stopTurn(current.turn); current.turn = null; }
    clearSilence(current);
    if (current.sessionTimer !== null) window.clearTimeout(current.sessionTimer);
    if (current.stt) {
      const socket = current.stt;
      socket.onmessage = null; socket.onclose = null; socket.onerror = null;
      try { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({type: "CloseStream"})); socket.close(); } catch { /* closing */ }
    }
    if (current.worklet) { current.worklet.port.onmessage = null; current.worklet.disconnect(); }
    current.micMeter?.disconnect();
    current.playbackMeter.disconnect();
    current.micSource?.disconnect();
    current.sink?.disconnect();
    current.playback.disconnect();
    current.stream?.getTracks().forEach(track => track.stop());
    void current.ctx.close().catch(() => undefined);
  }

  /** Ends voice mode and releases everything: sockets, microphone, timers and the AudioContext. */
  function end(notice: string | null = null) {
    const current = session;
    session = null;
    if (current) teardown(current);
    dispatch("STOP");
    callbacks.onCaption("");
    callbacks.onNotice(notice);
    callbacks.onMuted(false);
  }

  /**
   * Starts voice mode. `ctx` must be created inside the tap that opened voice
   * mode: iPhone Safari only lets audio start from a user gesture.
   */
  async function start(ctx: AudioContext) {
    if (session) { void ctx.close().catch(() => undefined); return; }
    const playback = ctx.createGain();
    playback.connect(ctx.destination);
    const current: Session = {
      ctx, closed: false, stream: null, micSource: null, worklet: null, sink: null, playback, micMeter: null,
      playbackMeter: createLevelMeter(ctx, playback), stt: null, turn: null, nextTts: null,
      silenceTimer: null, sessionTimer: null, blockedTurn: -1, transcript: "", muted: false,
    };
    session = current;
    callbacks.onNotice(null);
    callbacks.onCards([]);
    callbacks.onMuted(false);
    try {
      void ctx.resume();
      // iPhone Safari: keep the answer on the loudspeaker while the microphone is open.
      const audioSession = (navigator as Navigator & {audioSession?: {type: string}}).audioSession;
      if (audioSession) audioSession.type = "play-and-record";
      // Ask for the speech-to-text token and load the capture worklet while the microphone opens, not after.
      const tokenRequest = getVoiceToken<{token: string; keyterms?: string[]}>("deepgram", context.organizationId);
      const workletReady = ctx.audioWorklet.addModule("/voice/pcm-worklet.js");
      tokenRequest.catch(() => undefined);
      workletReady.catch(() => undefined);
      try {
        // Echo cancellation keeps the Copilot's own voice out; browser noise suppression is off because it clips
        // quiet word beginnings and endings (Deepgram's guidance for speech recognition).
        current.stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1}});
      } catch (error) {
        throw new VoiceError(microphoneErrorMessage(error));
      }
      if (current.closed) return;
      await workletReady;
      if (current.closed) return;
      current.nextTts = fetchTtsToken();

      current.micSource = ctx.createMediaStreamSource(current.stream);
      current.micMeter = createLevelMeter(ctx, current.micSource);
      current.worklet = new AudioWorkletNode(ctx, "estateos-pcm-capture", {numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: {targetRate: 16_000}});
      current.sink = ctx.createGain();
      current.sink.gain.value = 0;
      current.micSource.connect(current.worklet);
      current.worklet.connect(current.sink);
      current.sink.connect(ctx.destination);
      // Speech captured before the socket is open is kept (up to 12 s) and sent the moment it opens,
      // so the first words after tapping the orb are never lost.
      const early: ArrayBuffer[] = [];
      current.worklet.port.onmessage = event => {
        const socket = current.stt;
        if (socket?.readyState === WebSocket.OPEN) socket.send(event.data as ArrayBuffer);
        else if (early.length < 150) early.push(event.data as ArrayBuffer);
      };
      dispatch("START");

      const {token, keyterms} = await tokenRequest;
      if (current.closed) return;
      const socket = new WebSocket(deepgramFluxUrl(Array.isArray(keyterms) ? keyterms : []), ["bearer", token]);
      current.stt = socket;
      socket.binaryType = "arraybuffer";
      await new Promise<void>((resolve, reject) => {
        socket.onopen = () => resolve();
        socket.onerror = () => reject(new VoiceError(CONNECT_FAILED));
        socket.onclose = () => reject(new VoiceError(CONNECT_FAILED));
      });
      if (current.closed) return;
      socket.onerror = null;
      socket.onclose = () => { if (session === current) end(DROPPED); };
      socket.onmessage = event => onSttMessage(current, event.data);
      for (const chunk of early.splice(0)) socket.send(chunk);
      current.sessionTimer = window.setTimeout(() => { if (session === current) end("Voice mode ended after 15 minutes. Tap the orb to start again."); }, VOICE_LIMITS.sessionMs);
      armSilence(current);
    } catch (error) {
      if (session !== current) return;
      end(error instanceof VoiceError || error instanceof CopilotRequestError ? error.message : "Voice mode could not start. Try again.");
    }
  }

  /** The orb: interrupts an answer; while listening, ends the turn now if something was said. */
  function tap() {
    const current = session;
    if (!current) return;
    if (state === "thinking" || state === "speaking") { interrupt(); return; }
    if (state === "listening" && current.transcript && current.stt?.readyState === WebSocket.OPEN) current.stt.send(JSON.stringify({type: "ForceEndTurn"}));
  }

  function toggleMute() {
    const current = session;
    if (!current?.stream) return;
    current.muted = !current.muted;
    // A muted track sends silence, so the speech-to-text socket stays open.
    current.stream.getAudioTracks().forEach(track => { track.enabled = !current.muted; });
    callbacks.onMuted(current.muted);
  }

  /** 0..1 for the orb: the mic while listening, the answer while speaking. */
  function getLevel() {
    const current = session;
    if (!current) return 0;
    if (state === "speaking") return current.playbackMeter.getLevel();
    if (state === "listening" && !current.muted) return current.micMeter?.getLevel() ?? 0;
    return 0;
  }

  function setContext(next: VoiceContext) { context = next; }

  return {setContext, start, tap, interrupt, toggleMute, getLevel, end: () => end(null), isActive: () => session !== null};
}
