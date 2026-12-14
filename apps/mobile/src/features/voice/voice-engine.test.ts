import type { CopilotStreamEvent } from "@estateos/shared/mobile";

import { createVoiceEngine, VoiceError, type Microphone, type SocketLike, type Speaker, type VoicePorts } from "./voice-engine";

/** A WebSocket the test opens, feeds and inspects. */
class FakeSocket implements SocketLike {
  readyState = 0;
  sent: unknown[] = [];
  onopen: SocketLike["onopen"] = null;
  onmessage: SocketLike["onmessage"] = null;
  onclose: SocketLike["onclose"] = null;
  onerror: SocketLike["onerror"] = null;
  constructor(readonly url: string, readonly protocols?: string[]) {}
  send(data: string | ArrayBufferView | ArrayBuffer) { this.sent.push(data); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.({}); }
  receive(message: object) { this.onmessage?.({ data: JSON.stringify(message) }); }
  json() { return this.sent.filter((item): item is string => typeof item === "string").map(item => JSON.parse(item) as Record<string, unknown>); }
}

const done = (conversationId: string): CopilotStreamEvent => ({ type: "done", conversationId, title: null, saved: true, usage: { inputTokens: 1, outputTokens: 1 } });

function setup(overrides: Partial<VoicePorts> = {}) {
  const sockets: FakeSocket[] = [];
  let onChunk: ((pcm: Uint8Array) => void) | null = null;
  const microphone: Microphone & { chunk: (pcm: Uint8Array) => void } = {
    start: jest.fn(async (callback: (pcm: Uint8Array) => void) => { onChunk = callback; }),
    stop: jest.fn(),
    setMuted: jest.fn(),
    level: () => 0.5,
    chunk: pcm => onChunk?.(pcm),
  };
  const speaker: Speaker = { play: jest.fn(() => 0), remaining: jest.fn(() => 0), stop: jest.fn(), level: () => 0.8, close: jest.fn() };
  const release = jest.fn();
  const chats: (Parameters<VoicePorts["chat"]>[0] & { resolve: () => void; reject: (error: unknown) => void })[] = [];
  const ports: VoicePorts = {
    sttToken: jest.fn(async () => ({ token: "stt-token", keyterms: ["Dubai Marina"] })),
    ttsToken: jest.fn(async () => ({ token: "tts-token", voiceId: "voice12345" })),
    chat: jest.fn(input => new Promise<void>((resolve, reject) => { chats.push({ ...input, resolve, reject }); })),
    openSocket: jest.fn((url: string, protocols?: string[]) => { const socket = new FakeSocket(url, protocols); sockets.push(socket); return socket; }),
    openAudio: jest.fn(async () => ({ microphone, speaker, release })),
    errorMessage: error => (error instanceof Error && error.message.startsWith("safe:") ? error.message.slice(5) : null),
    isQuotaError: error => error instanceof Error && error.message.includes("allowance"),
    ...overrides,
  };
  const seen = { states: [] as string[], captions: [] as string[], notices: [] as (string | null)[], saved: [] as string[] };
  const engine = createVoiceEngine({
    onState: state => seen.states.push(state),
    onCaption: caption => seen.captions.push(caption),
    onNotice: notice => seen.notices.push(notice),
    onCards: () => undefined,
    onMuted: () => undefined,
  }, ports);
  engine.setContext({ conversationId: null, onTurnSaved: id => seen.saved.push(id) });
  return { engine, ports, sockets, microphone, speaker, release, chats, seen };
}

async function flush() {
  for (let index = 0; index < 10; index += 1) await Promise.resolve();
}

/** Starts a session and opens the speech-to-text socket; returns that socket. */
async function listen(harness: ReturnType<typeof setup>) {
  const started = harness.engine.start();
  await flush();
  const stt = harness.sockets[0];
  if (!stt) throw new Error("no speech-to-text socket");
  stt.open();
  await started;
  return stt;
}

const turn = (event: string, transcript: string, index = 0) => ({ type: "TurnInfo", event, transcript, turn_index: index });

/** Asks a question and opens the speech socket for its answer. */
async function ask(harness: ReturnType<typeof setup>, stt: FakeSocket, question: string, index = 0) {
  stt.receive(turn("EndOfTurn", question, index));
  await flush();
  const tts = harness.sockets.at(-1);
  if (!tts || tts === stt) throw new Error("no text-to-speech socket");
  tts.open();
  const chat = harness.chats.at(-1);
  if (!chat) throw new Error("no chat request");
  return { tts, chat };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("voice engine", () => {
  it("streams the microphone to Deepgram with the web's Flux settings, keeping words spoken before it connects", async () => {
    const harness = setup();
    const started = harness.engine.start();
    await flush();
    harness.microphone.chunk(new Uint8Array([1, 2]));
    const stt = harness.sockets[0]!;
    expect(stt.url).toMatch(/^wss:\/\/api\.deepgram\.com\/v2\/listen\?/);
    expect(stt.url).toContain("sample_rate=16000");
    expect(stt.url).toContain("keyterm=Dubai+Marina");
    expect(stt.protocols).toEqual(["bearer", "stt-token"]);
    expect(stt.sent).toEqual([]);
    stt.open();
    await started;
    harness.microphone.chunk(new Uint8Array([3, 4]));
    expect(stt.sent).toEqual([new Uint8Array([1, 2]), new Uint8Array([3, 4])]);
    expect(harness.seen.states).toEqual(["listening"]);
  });

  it("answers a finished question out loud, then continues the same conversation", async () => {
    const harness = setup();
    const stt = await listen(harness);
    const { tts, chat } = await ask(harness, stt, "show my, uh, overdue follow-ups");

    expect(chat.message).toBe("Show my overdue follow-ups");
    expect(chat.conversationId).toBeNull();
    expect(harness.seen.states).toEqual(["listening", "thinking"]);
    expect(harness.seen.captions).toContain("Show my overdue follow-ups");
    expect(tts.url).toContain("/text-to-speech/voice12345/stream-input");
    expect(tts.url).toContain("single_use_token=tts-token");

    chat.onEvent({ type: "text", text: "You have **two**. The first is " });
    expect(tts.json()).toEqual([{ text: " " }, { text: "You have two. ", flush: true }]);

    tts.receive({ audio: "AAD/fw==", normalizedAlignment: { chars: ["Y", "o", "u"] } });
    expect(harness.speaker.play).toHaveBeenCalledWith(new Float32Array([0, 32767 / 32768]));
    expect(harness.seen.states.at(-1)).toBe("speaking");

    chat.onEvent(done("c1"));
    expect(harness.seen.saved).toEqual(["c1"]);
    expect(tts.json().slice(2)).toEqual([{ text: "The first is ", flush: true }, { text: "" }]);
    tts.receive({ isFinal: true });
    jest.advanceTimersByTime(100);
    expect(harness.seen.states.at(-1)).toBe("listening");

    const next = await ask(harness, stt, "And tomorrow?", 1);
    expect(next.chat.conversationId).toBe("c1");
  });

  it("starts answering early on EagerEndOfTurn, silently until EndOfTurn confirms the same words", async () => {
    const harness = setup();
    const stt = await listen(harness);
    stt.receive(turn("EagerEndOfTurn", "what is new today"));
    await flush();
    const chat = harness.chats[0]!;
    expect(chat.message).toBe("What is new today");
    chat.onEvent({ type: "text", text: "Three new leads. " });
    expect(harness.seen.states).toEqual(["listening"]);
    expect(harness.sockets).toHaveLength(1);

    stt.receive(turn("EndOfTurn", "what is new today"));
    await flush();
    expect(harness.chats).toHaveLength(1);
    expect(harness.seen.states.at(-1)).toBe("thinking");
    const tts = harness.sockets[1]!;
    tts.open();
    expect(tts.json()).toContainEqual({ text: "Three new leads. ", flush: true });
  });

  it("drops the early answer when the speaker carries on", async () => {
    const harness = setup();
    const stt = await listen(harness);
    stt.receive(turn("EagerEndOfTurn", "show leads"));
    await flush();
    stt.receive(turn("TurnResumed", "show leads in Dubai Marina"));
    expect(harness.chats[0]!.signal.aborted).toBe(true);
    expect(harness.seen.states).toEqual(["listening"]);
  });

  it("is interrupted by two spoken words, but not by a cough or its own echo", async () => {
    const harness = setup();
    const stt = await listen(harness);
    const { tts, chat } = await ask(harness, stt, "list my leads");
    tts.receive({ audio: "AAAAAA==" });
    expect(harness.seen.states.at(-1)).toBe("speaking");

    stt.receive(turn("Update", "uh", 1));
    expect(harness.seen.states.at(-1)).toBe("speaking");
    stt.receive(turn("Update", "wait stop", 2));
    expect(harness.seen.states.at(-1)).toBe("listening");
    expect(chat.signal.aborted).toBe(true);
    expect(harness.speaker.stop).toHaveBeenCalled();
  });

  it("says when the monthly allowance is used up, then ends voice mode", async () => {
    const harness = setup();
    const stt = await listen(harness);
    const { tts, chat } = await ask(harness, stt, "how many leads");
    chat.reject(new Error("safe:You have used this month's AI allowance."));
    await flush();
    expect(harness.seen.captions.at(-1)).toBe("You have used this month's AI allowance.");
    expect(tts.json()).toContainEqual({ text: "You have used this month's AI allowance. ", flush: true });
    tts.receive({ audio: "AAAAAA==" });
    tts.receive({ isFinal: true });
    jest.advanceTimersByTime(100);
    expect(harness.seen.states.at(-1)).toBe("idle");
    expect(harness.seen.notices.at(-1)).toBe("You have used this month's AI allowance.");
  });

  it("shows the server's reason when an answer fails, and listens again", async () => {
    const harness = setup();
    const stt = await listen(harness);
    const { chat } = await ask(harness, stt, "how many leads");
    chat.reject(new Error("safe:Too many questions. Wait a moment."));
    await flush();
    expect(harness.seen.states.at(-1)).toBe("listening");
    expect(harness.seen.notices.at(-1)).toBe("Too many questions. Wait a moment.");
  });

  it("ends after a minute of silence and releases the microphone, speaker, audio session and socket", async () => {
    const harness = setup();
    const stt = await listen(harness);
    jest.advanceTimersByTime(60_000);
    expect(harness.seen.states.at(-1)).toBe("idle");
    expect(harness.seen.notices.at(-1)).toMatch(/a minute of silence/);
    expect(stt.json()).toContainEqual({ type: "CloseStream" });
    expect(harness.microphone.stop).toHaveBeenCalled();
    expect(harness.speaker.close).toHaveBeenCalled();
    expect(harness.release).toHaveBeenCalled();
  });

  it("explains a refused microphone and never connects", async () => {
    const harness = setup({ openAudio: jest.fn(async () => { throw new VoiceError("Microphone access is off for EstateOS."); }) });
    await harness.engine.start();
    expect(harness.seen.notices.at(-1)).toBe("Microphone access is off for EstateOS.");
    expect(harness.sockets).toHaveLength(0);
    expect(harness.engine.isActive()).toBe(false);
  });

  it("ignores silence read as a full stop, and the orb ends a question early", async () => {
    const harness = setup();
    const stt = await listen(harness);
    stt.receive(turn("EndOfTurn", "."));
    await flush();
    expect(harness.chats).toHaveLength(0);
    stt.receive(turn("Update", "show my tasks", 1));
    harness.engine.tap();
    expect(stt.json()).toContainEqual({ type: "ForceEndTurn" });
  });
});
