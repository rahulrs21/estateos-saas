import {
  cleanTranscript,
  deepgramFluxUrl,
  elevenLabsStreamUrl,
  isBargeIn,
  isQuestion,
  nextVoiceState,
  speechText,
  takeSentences,
  VOICE_LIMITS,
  type VoiceEvent,
  type VoiceState,
} from "@estateos/shared/ai";
import type { CopilotCard, CopilotStreamEvent } from "@estateos/shared/mobile";

import { decodeBase64, pcm16ToFloat } from "./pcm";

/*
 * Copilot voice mode on the phone: a port of the web's engine (src/modules/ai/voice/voice-engine.ts),
 * with the same turn rules, shared through @estateos/shared/ai. One owner for every socket, timer and
 * audio node, so end() releases all of them.
 *
 *   microphone (16 kHz PCM) → Deepgram Flux (detects the end of the question)
 *     → POST /api/ai/chat with mode "voice" (same tools, permissions and allowance as typing)
 *     → answer cut into sentences → ElevenLabs Flash stream-input (raw 24 kHz PCM) → speaker
 *
 * The phone only ever holds short-lived provider tokens from /api/voice/*. Everything that touches
 * the phone or the network comes in through VoicePorts, so the engine itself is plain TypeScript.
 */

const TTS_TOKEN_MAX_AGE_MS = 10 * 60_000;
const CONNECT_FAILED = "Voice mode could not connect. Try again in a moment.";
const DROPPED = "The voice connection dropped. Tap the orb to start again.";
const OPEN = 1;
const CLOSED = 3;

/** An error whose message is safe to show as it is. */
export class VoiceError extends Error {}

/** The parts of a WebSocket the engine uses (React Native's WebSocket in the app, a fake in tests). */
export interface SocketLike {
  readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code?: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string | ArrayBufferView | ArrayBuffer): void;
  close(code?: number): void;
}

export interface Microphone {
  /** Starts sending 100 ms chunks of 16 kHz, 16-bit mono PCM. Rejects with a VoiceError. */
  start(onChunk: (pcm: Uint8Array) => void): Promise<void>;
  stop(): void;
  /** Muted, the microphone sends silence, so the speech-to-text socket stays open. */
  setMuted(muted: boolean): void;
  /** 0..1, for the orb. */
  level(): number;
}

export interface Speaker {
  /** Plays 24 kHz samples straight after anything already queued; returns the seconds until they start. */
  play(samples: Float32Array<ArrayBuffer>): number;
  /** Seconds until everything queued has played. */
  remaining(): number;
  /** Stops and forgets everything queued. */
  stop(): void;
  /** 0..1 of what is playing now, for the orb. */
  level(): number;
  close(): void;
}

export interface VoicePorts {
  /** POST /api/voice/deepgram-token. */
  sttToken(): Promise<{ token: string; keyterms: string[] }>;
  /** POST /api/voice/tts-token (single use: one per spoken answer). */
  ttsToken(): Promise<{ token: string; voiceId: string }>;
  /** POST /api/ai/chat with mode "voice"; rejects if the answer stream breaks off. */
  chat(input: { message: string; conversationId: string | null; signal: AbortSignal; onEvent: (event: CopilotStreamEvent) => void }): Promise<void>;
  openSocket(url: string, protocols?: string[]): SocketLike;
  /** Asks for the microphone and opens the audio session. Rejects with a VoiceError. */
  openAudio(): Promise<{ microphone: Microphone; speaker: Speaker; release: () => void }>;
  /** A server error's safe message, or null for anything else. */
  errorMessage(error: unknown): string | null;
  /** The member's or company's monthly AI allowance is used up. */
  isQuotaError(error: unknown): boolean;
}

export interface VoiceCallbacks {
  onState: (state: VoiceState) => void;
  onCaption: (caption: string) => void;
  onNotice: (message: string | null) => void;
  onCards: (cards: CopilotCard[]) => void;
  onMuted: (muted: boolean) => void;
}

export interface VoiceContext {
  conversationId: string | null;
  /** A spoken exchange was saved to this conversation. */
  onTurnSaved: (conversationId: string) => void;
}

type Timer = ReturnType<typeof setTimeout>;
interface TtsToken { token: string; voiceId: string }

interface Turn {
  chat: AbortController;
  /** Fetched while the member was talking; the socket opens when the question is confirmed. */
  ttsToken: Promise<TtsToken>;
  tts: SocketLike | null;
  ttsOpening: boolean;
  pending: string[];
  textBuffer: string;
  carry: Uint8Array | null;
  timers: Set<Timer>;
  spoken: string;
  heardAudio: boolean;
  chatDone: boolean;
  ttsFinal: boolean;
  /** Speak this turn's message, then end the session (monthly allowance used up). */
  endAfter: string | null;
  question: string;
  /** False while the answer was started early (Flux EagerEndOfTurn): held, unseen and unspoken, until confirmed. */
  confirmed: boolean;
  held: CopilotStreamEvent[];
  pendingError: unknown;
}

interface Session {
  closed: boolean;
  microphone: Microphone | null;
  speaker: Speaker | null;
  release: (() => void) | null;
  stt: SocketLike | null;
  turn: Turn | null;
  nextTts: { at: number; token: Promise<TtsToken> } | null;
  silenceTimer: Timer | null;
  sessionTimer: Timer | null;
  /** Flux turns heard while the Copilot was answering that were not accepted as interruptions (echo, coughs). */
  blockedTurn: number;
  transcript: string;
  muted: boolean;
}

/** The sentence being spoken now: the unfinished tail, or else the last finished sentence. */
function currentSentence(spoken: string) {
  const { sentences, rest } = takeSentences(spoken);
  return rest.trim() || sentences[sentences.length - 1] || "";
}

export type VoiceEngine = ReturnType<typeof createVoiceEngine>;

export function createVoiceEngine(callbacks: VoiceCallbacks, ports: VoicePorts) {
  let state: VoiceState = "idle";
  let session: Session | null = null;
  let context: VoiceContext = { conversationId: null, onTurnSaved: () => undefined };

  const dispatch = (event: VoiceEvent) => {
    const next = nextVoiceState(state, event);
    if (next !== state) { state = next; callbacks.onState(next); }
  };

  // --- Timers -----------------------------------------------------------------

  function clearSilence(current: Session) {
    if (current.silenceTimer !== null) clearTimeout(current.silenceTimer);
    current.silenceTimer = null;
  }
  function armSilence(current: Session) {
    clearSilence(current);
    current.silenceTimer = setTimeout(() => {
      if (session === current && state === "listening") end("Voice mode ended after a minute of silence. Tap the orb to start again.");
    }, VOICE_LIMITS.silenceMs);
  }

  // --- Text to speech ---------------------------------------------------------

  function fetchTtsToken() {
    const token = ports.ttsToken();
    token.catch(() => undefined); // handled where it is used
    return { at: Date.now(), token };
  }
  /** Uses the token fetched while the member was talking and fetches the next one. */
  function takeTtsToken(current: Session) {
    const ready = current.nextTts && Date.now() - current.nextTts.at < TTS_TOKEN_MAX_AGE_MS ? current.nextTts : fetchTtsToken();
    current.nextTts = fetchTtsToken();
    return ready.token;
  }

  function sendTts(turn: Turn, message: Record<string, unknown>) {
    if (turn.tts?.readyState === OPEN) turn.tts.send(JSON.stringify(message));
  }

  function queueSpeech(turn: Turn, sentence: string) {
    const text = speechText(sentence);
    if (!text) return;
    if (turn.tts?.readyState === OPEN) { sendTts(turn, { text: `${text} `, flush: true }); return; }
    turn.pending.push(text);
    const current = session;
    if (current && !turn.tts && !turn.ttsOpening) { turn.ttsOpening = true; void openTts(current, turn); }
  }

  function closeTtsInput(turn: Turn) {
    turn.chatDone = true;
    // Nothing was ever spoken (an empty answer after cleanup): there is no socket to wait for.
    if (!turn.tts && !turn.ttsOpening) turn.ttsFinal = true;
    sendTts(turn, { text: "" });
    maybeFinish(turn);
  }

  async function openTts(current: Session, turn: Turn) {
    let token: TtsToken;
    try { token = await turn.ttsToken; } catch (error) {
      if (current.turn === turn) answerFailed(current, turn, ports.errorMessage(error) ?? CONNECT_FAILED);
      return;
    }
    if (current.turn !== turn || current.closed) return;
    const socket = ports.openSocket(elevenLabsStreamUrl(token.voiceId, token.token));
    turn.tts = socket;
    socket.onopen = () => {
      if (current.turn !== turn) { socket.close(); return; }
      socket.send(JSON.stringify({ text: " " }));
      for (const text of turn.pending.splice(0)) socket.send(JSON.stringify({ text: `${text} `, flush: true }));
      if (turn.chatDone) socket.send(JSON.stringify({ text: "" }));
    };
    socket.onmessage = event => {
      if (current.turn !== turn) return;
      let message: { audio?: string | null; isFinal?: boolean | null; error?: string; normalizedAlignment?: { chars?: string[] } | null };
      try { message = JSON.parse(String(event.data)) as typeof message; } catch { return; }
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
    const speaker = current.speaker;
    if (!speaker) return;
    let bytes = decodeBase64(base64);
    if (turn.carry) {
      const joined = new Uint8Array(turn.carry.length + bytes.length);
      joined.set(turn.carry);
      joined.set(bytes, turn.carry.length);
      bytes = joined;
      turn.carry = null;
    }
    if (bytes.length % 2) { turn.carry = bytes.slice(-1); bytes = bytes.slice(0, -1); }
    if (!bytes.length) return;
    const startsIn = speaker.play(pcm16ToFloat(bytes));
    if (!turn.heardAudio) { turn.heardAudio = true; dispatch("FIRST_AUDIO"); }
    if (chars) {
      const timer = setTimeout(() => {
        turn.timers.delete(timer);
        if (current.turn !== turn) return;
        turn.spoken += chars;
        callbacks.onCaption(currentSentence(turn.spoken));
      }, Math.max(0, startsIn * 1000));
      turn.timers.add(timer);
    }
  }

  function maybeFinish(turn: Turn) {
    const current = session;
    if (!current || current.turn !== turn || !turn.chatDone || !turn.ttsFinal) return;
    const wait = Math.max(0, (current.speaker?.remaining() ?? 0) * 1000) + 60;
    const timer = setTimeout(() => {
      if (current.turn !== turn) return;
      stopTurn(current, turn);
      current.turn = null;
      if (turn.endAfter) { end(turn.endAfter); return; }
      dispatch(turn.heardAudio ? "PLAYBACK_DONE" : "ANSWER_FAILED");
      callbacks.onCaption("");
      armSilence(current);
    }, wait);
    turn.timers.add(timer);
  }

  // --- Turns ------------------------------------------------------------------

  function stopTurn(current: Session, turn: Turn) {
    turn.chat.abort();
    for (const timer of turn.timers) clearTimeout(timer);
    turn.timers.clear();
    current.speaker?.stop();
    if (turn.tts && turn.tts.readyState < CLOSED) { try { turn.tts.close(); } catch { /* closing */ } }
  }

  function answerFailed(current: Session, turn: Turn, message: string) {
    if (current.turn !== turn) return;
    stopTurn(current, turn);
    current.turn = null;
    dispatch("ANSWER_FAILED");
    callbacks.onCaption("");
    callbacks.onNotice(message);
    armSilence(current);
  }

  function onChatEvent(current: Session, turn: Turn, event: CopilotStreamEvent) {
    if (current.turn !== turn) return;
    if (!turn.confirmed) { turn.held.push(event); return; }
    if (event.type === "text") {
      turn.textBuffer += event.text;
      const { sentences, rest } = takeSentences(turn.textBuffer);
      turn.textBuffer = rest;
      for (const sentence of sentences) queueSpeech(turn, sentence);
    } else if (event.type === "cards") {
      callbacks.onCards(event.cards);
    } else if (event.type === "done") {
      queueSpeech(turn, turn.textBuffer);
      turn.textBuffer = "";
      // Later turns in this session continue the same conversation.
      context = { ...context, conversationId: event.conversationId };
      context.onTurnSaved(event.conversationId);
      closeTtsInput(turn);
    } else if (event.type === "error") {
      answerFailed(current, turn, event.message);
    }
  }

  /** A failed chat request for a confirmed turn (the monthly allowance case is spoken, then ends the session). */
  function chatFailed(current: Session, turn: Turn, error: unknown) {
    if (current.turn !== turn) return;
    if (ports.isQuotaError(error)) {
      const message = ports.errorMessage(error) ?? "You have used this month's AI allowance.";
      turn.endAfter = message;
      callbacks.onCaption(message);
      queueSpeech(turn, message);
      closeTtsInput(turn);
      return;
    }
    answerFailed(current, turn, ports.errorMessage(error) ?? "The Copilot could not answer. Try again.");
  }

  /** The question is final: show it, open the speech socket and release anything the early answer produced. */
  function confirm(current: Session, turn: Turn) {
    if (turn.confirmed || current.turn !== turn) return;
    turn.confirmed = true;
    dispatch("END_OF_TURN");
    clearSilence(current);
    callbacks.onCaption(turn.question);
    callbacks.onCards([]);
    callbacks.onNotice(null);
    // Connect text-to-speech now rather than when the first sentence is ready, so the handshake is done.
    if (!turn.tts && !turn.ttsOpening) { turn.ttsOpening = true; void openTts(current, turn); }
    for (const event of turn.held.splice(0)) {
      if (current.turn !== turn) return;
      onChatEvent(current, turn, event);
    }
    if (turn.pendingError !== null && current.turn === turn) chatFailed(current, turn, turn.pendingError);
  }

  /** Starts answering `text`. An early (speculative) answer stays silent until confirm(). */
  async function submit(current: Session, text: string, speculative = false) {
    const turn: Turn = {
      chat: new AbortController(), ttsToken: takeTtsToken(current), tts: null, ttsOpening: false, pending: [], textBuffer: "", carry: null,
      timers: new Set(), spoken: "", heardAudio: false, chatDone: false, ttsFinal: false, endAfter: null, question: text, confirmed: false,
      held: [], pendingError: null,
    };
    current.turn = turn;
    if (!speculative) confirm(current, turn);
    try {
      await ports.chat({ message: text, conversationId: context.conversationId, signal: turn.chat.signal, onEvent: event => onChatEvent(current, turn, event) });
    } catch (error) {
      if (current.turn !== turn) return; // interrupted, dropped or ended
      if (!turn.confirmed) { turn.pendingError = error ?? new Error("The Copilot could not answer."); return; }
      chatFailed(current, turn, error);
    }
  }

  /** Stops the answer now (playback, speech generation and the Copilot's stream) and listens again. */
  function interrupt() {
    const current = session;
    const turn = current?.turn;
    if (!current || !turn) return;
    stopTurn(current, turn);
    current.turn = null;
    dispatch("INTERRUPT");
    callbacks.onCaption("");
    armSilence(current);
  }

  // --- Speech to text ---------------------------------------------------------

  function onSttMessage(current: Session, raw: unknown) {
    let message: { type?: string; event?: string; transcript?: string; turn_index?: number };
    try { message = JSON.parse(String(raw)) as typeof message; } catch { return; }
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
      stopTurn(current, draft);
      current.turn = null;
    }
    if (message.event === "EagerEndOfTurn") {
      // Probably the end of the question: start answering now, silently, in case EndOfTurn confirms it.
      const question = cleanTranscript(transcript);
      if (isQuestion(question) && !current.turn) void submit(current, question, true);
    }
    if (message.event === "EndOfTurn") {
      current.transcript = "";
      // Silence or noise read as "." never reaches the Copilot (or the monthly allowance).
      const question = cleanTranscript(transcript);
      if (draft && draft.question === question) { confirm(current, draft); return; }
      if (draft) { stopTurn(current, draft); current.turn = null; }
      if (isQuestion(question)) void submit(current, question);
      else callbacks.onCaption("");
    }
  }

  // --- Session ----------------------------------------------------------------

  function teardown(current: Session) {
    current.closed = true;
    if (current.turn) { stopTurn(current, current.turn); current.turn = null; }
    clearSilence(current);
    if (current.sessionTimer !== null) clearTimeout(current.sessionTimer);
    if (current.stt) {
      const socket = current.stt;
      socket.onmessage = null; socket.onclose = null; socket.onerror = null; socket.onopen = null;
      try { if (socket.readyState === OPEN) socket.send(JSON.stringify({ type: "CloseStream" })); socket.close(); } catch { /* closing */ }
    }
    current.microphone?.stop();
    current.speaker?.close();
    current.release?.();
  }

  /** Ends voice mode and releases everything: sockets, microphone, speaker and timers. */
  function end(notice: string | null = null) {
    const current = session;
    session = null;
    if (current) teardown(current);
    dispatch("STOP");
    callbacks.onCaption("");
    callbacks.onNotice(notice);
    callbacks.onMuted(false);
  }

  /** Starts voice mode: microphone, speech-to-text socket, then listening. */
  async function start() {
    if (session) return;
    const current: Session = {
      closed: false, microphone: null, speaker: null, release: null, stt: null, turn: null, nextTts: null,
      silenceTimer: null, sessionTimer: null, blockedTurn: -1, transcript: "", muted: false,
    };
    session = current;
    callbacks.onNotice(null);
    callbacks.onCards([]);
    callbacks.onMuted(false);
    try {
      // Ask for the speech-to-text token while the microphone opens, not after.
      const tokenRequest = ports.sttToken();
      tokenRequest.catch(() => undefined);
      const audio = await ports.openAudio();
      if (current.closed) { audio.release(); return; }
      current.microphone = audio.microphone;
      current.speaker = audio.speaker;
      current.release = audio.release;
      current.nextTts = fetchTtsToken();

      // Speech captured before the socket is open is kept (up to 15 s) and sent the moment it opens,
      // so the first words are never lost.
      const early: Uint8Array[] = [];
      await audio.microphone.start(chunk => {
        const socket = current.stt;
        if (socket?.readyState === OPEN) socket.send(chunk);
        else if (early.length < 150) early.push(chunk);
      });
      if (current.closed) return;
      dispatch("START");

      const { token, keyterms } = await tokenRequest;
      if (current.closed) return;
      const socket = ports.openSocket(deepgramFluxUrl(keyterms), ["bearer", token]);
      current.stt = socket;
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
      current.sessionTimer = setTimeout(() => { if (session === current) end("Voice mode ended after 15 minutes. Tap the orb to start again."); }, VOICE_LIMITS.sessionMs);
      armSilence(current);
    } catch (error) {
      if (session !== current) return;
      end(error instanceof VoiceError ? error.message : ports.errorMessage(error) ?? "Voice mode could not start. Try again.");
    }
  }

  /** The orb: interrupts an answer; while listening, ends the turn now if something was said. */
  function tap() {
    const current = session;
    if (!current) return;
    if (state === "thinking" || state === "speaking") { interrupt(); return; }
    if (state === "listening" && current.transcript && current.stt?.readyState === OPEN) current.stt.send(JSON.stringify({ type: "ForceEndTurn" }));
  }

  function toggleMute() {
    const current = session;
    if (!current?.microphone) return;
    current.muted = !current.muted;
    current.microphone.setMuted(current.muted);
    callbacks.onMuted(current.muted);
  }

  /** 0..1 for the orb: the microphone while listening, the answer while speaking. */
  function getLevel() {
    const current = session;
    if (!current) return 0;
    if (state === "speaking") return current.speaker?.level() ?? 0;
    if (state === "listening" && !current.muted) return current.microphone?.level() ?? 0;
    return 0;
  }

  function setContext(next: VoiceContext) { context = next; }

  return { setContext, start, tap, interrupt, toggleMute, getLevel, end, isActive: () => session !== null };
}
