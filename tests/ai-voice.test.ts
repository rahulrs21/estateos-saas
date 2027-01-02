import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, it } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { readAiConfig } from "../src/modules/ai/config";
import { runCopilotTurn, type CopilotEvent, type ModelStream } from "../src/modules/ai/loop";
import { chatRequestSchema } from "../src/modules/ai/policy";
import { COPILOT_SYSTEM_PROMPT, requestContextPrompt, VOICE_MODE_PROMPT } from "../src/modules/ai/prompt";
import { mapAnthropicError } from "../src/modules/ai/provider-errors";
import { phoneEvent } from "../src/modules/ai/protocol";
import { MAX_RECORD_CARDS, mergeRecordCards, parseRecordCards, phoneRecordCards, recordCardsFor, serializeRecordCards, type RecordCard } from "../src/modules/ai/tools/cards";
import { createToolExecutor, type ToolHandlers } from "../src/modules/ai/tools/registry";
import { deepgramFluxUrl, elevenLabsStreamUrl, readVoiceConfig } from "../src/modules/ai/voice/config";
import { buildKeyterms, cleanKeyterm, MAX_KEYTERM_CHARS, MAX_KEYTERMS, UAE_KEYTERMS } from "../src/modules/ai/voice/keyterms";
import { speechText, takeSentences } from "../src/modules/ai/voice/sentences";
import { cleanTranscript, isBargeIn, isQuestion, microphoneErrorMessage, nextVoiceState } from "../src/modules/ai/voice/voice-state";

// Pure voice-mode rules: no microphone, provider or model is used.

const ID = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("Voice mode request and prompt", () => {
  const schema = chatRequestSchema(4000);
  it("accepts mode voice or text and nothing else; identity fields stay rejected", () => {
    assert.equal(schema.parse({message: "Hi", mode: "voice"}).mode, "voice");
    assert.equal(schema.parse({message: "Hi", mode: "text"}).mode, "text");
    assert.equal(schema.parse({message: "Hi"}).mode, undefined);
    for (const mode of ["admin", "VOICE", "", 1]) assert.equal(schema.safeParse({message: "Hi", mode}).success, false, `rejects mode ${String(mode)}`);
    assert.equal(schema.safeParse({message: "Hi", mode: "voice", role: "OWNER"}).success, false);
  });

  it("adds the spoken-style rules only in voice mode, outside the cached static prompt", () => {
    const now = "2026-12-04T08:00:00Z";
    const voice = requestContextPrompt({companyName: "Agency", role: "AGENT", now, voice: true});
    const typed = requestContextPrompt({companyName: "Agency", role: "AGENT", now});
    assert.ok(voice.includes(VOICE_MODE_PROMPT));
    assert.ok(voice.includes("one to three short spoken sentences"));
    assert.ok(voice.includes("one point two million dirhams"));
    assert.ok(!typed.includes(VOICE_MODE_PROMPT));
    assert.ok(!COPILOT_SYSTEM_PROMPT.includes("speaking aloud"), "the cached block never changes between modes");
    assert.ok(voice.includes("only the leads and inventory assigned to them"), "the role scope still applies in voice mode");
  });
});

describe("Voice mode settings", () => {
  it("is off until both keys and a voice are set, naming only what is missing", () => {
    const none = readVoiceConfig({});
    assert.deepEqual(none, {ok: false, missing: ["DEEPGRAM_API_KEY", "ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID"]});
    const badVoice = readVoiceConfig({DEEPGRAM_API_KEY: "dg-secret", ELEVENLABS_API_KEY: "el-secret", ELEVENLABS_VOICE_ID: "../x"});
    assert.deepEqual(badVoice, {ok: false, missing: ["ELEVENLABS_VOICE_ID"]});
    assert.ok(!JSON.stringify(badVoice).includes("secret"), "never echoes key values");
    assert.equal(readVoiceConfig({DEEPGRAM_API_KEY: "a", ELEVENLABS_API_KEY: "b", ELEVENLABS_VOICE_ID: "21m00Tcm4TlvDq8ikWAM"}).ok, true);
  });

  it("builds provider URLs that carry only a short-lived token, never a key", () => {
    assert.equal(deepgramFluxUrl(), "wss://api.deepgram.com/v2/listen?model=flux-general-en&encoding=linear16&sample_rate=16000&eot_threshold=0.7&eager_eot_threshold=0.5&eot_timeout_ms=3000");
    const url = new URL(elevenLabsStreamUrl("21m00Tcm4TlvDq8ikWAM", "single-use-token"));
    assert.equal(url.origin, "wss://api.elevenlabs.io");
    assert.equal(url.pathname, "/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM/stream-input");
    assert.equal(url.searchParams.get("model_id"), "eleven_flash_v2_5");
    assert.equal(url.searchParams.get("output_format"), "pcm_24000");
    assert.equal(url.searchParams.get("inactivity_timeout"), "120", "long CRM lookups do not close the socket");
    assert.equal(url.searchParams.get("single_use_token"), "single-use-token");
    assert.equal(url.searchParams.get("xi-api-key"), null);
  });
});

describe("Voice mode keyterms", () => {
  it("puts the company's names first, then UAE terms, cleaned and de-duplicated", () => {
    const terms = buildKeyterms(["Creek Vista", "Sobha Realty", "creek vista", "  JVC  ", null, "", "x", "Line\nbreak", "<script>", "A".repeat(41)]);
    assert.deepEqual(terms.slice(0, 4), ["Creek Vista", "Sobha Realty", "JVC", "Line break"]);
    assert.ok(terms.includes("Dubai Marina") && terms.includes("off-plan"));
    assert.equal(terms.filter(term => term.toLowerCase() === "jvc").length, 1, "no duplicates across both lists");
    assert.ok(!terms.some(term => term.includes("<") || term.length > 40));
  });

  it("stays under Deepgram's limit and always leaves room for the UAE terms", () => {
    const many = Array.from({length: 500}, (_, index) => `Project Tower Number ${index}`);
    const terms = buildKeyterms(many);
    assert.ok(terms.length <= MAX_KEYTERMS);
    assert.ok(terms.join("").length <= MAX_KEYTERM_CHARS);
    for (const term of UAE_KEYTERMS) assert.ok(terms.includes(term), `keeps ${term}`);
    assert.equal(cleanKeyterm("Al Reem Island"), "Al Reem Island");
    assert.equal(cleanKeyterm("Dubai Hills Estate & Golf"), "Dubai Hills Estate & Golf");
  });

  it("adds each keyterm as its own URL parameter", () => {
    const url = new URL(deepgramFluxUrl(["Creek Vista", "JVC"]));
    assert.deepEqual(url.searchParams.getAll("keyterm"), ["Creek Vista", "JVC"]);
    assert.equal(url.searchParams.get("model"), "flux-general-en");
  });
});

describe("Microphone resampler (public/voice/pcm-worklet.js)", () => {
  /** Runs the worklet in a sandbox: a sine at `frequency` Hz in, 16 kHz PCM out. */
  function resample(inputRate: number, frequency: number, seconds = 1) {
    let Processor: new (options: unknown) => {process: (inputs: Float32Array[][]) => boolean; port: {postMessage: (buffer: ArrayBuffer) => void}} = undefined as never;
    const source = readFileSync(join(process.cwd(), "public/voice/pcm-worklet.js"), "utf8");
    runInNewContext(source, {sampleRate: inputRate, AudioWorkletProcessor: class { port = {postMessage: () => undefined}; }, registerProcessor: (_: string, value: typeof Processor) => { Processor = value; }, Math, Float32Array, Int16Array});
    const processor = new Processor({processorOptions: {targetRate: 16_000}});
    const out: number[] = [];
    processor.port.postMessage = buffer => { for (const value of new Int16Array(buffer)) out.push(value / 0x8000); };
    const total = Math.round(inputRate * seconds);
    for (let start = 0; start < total; start += 128) {
      const block = new Float32Array(128);
      for (let index = 0; index < 128; index++) block[index] = 0.5 * Math.sin(2 * Math.PI * frequency * (start + index) / inputRate);
      processor.process([[block]]);
    }
    return out;
  }
  const rms = (values: number[]) => Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length);

  for (const rate of [48_000, 44_100]) {
    it(`keeps speech frequencies and removes what 16 kHz cannot hold (${rate / 1000} kHz input)`, () => {
      const speech = resample(rate, 1_000);
      assert.ok(Math.abs(speech.length - 16_000) <= 1_400, `about one second of 16 kHz audio (${speech.length})`);
      const level = rms(speech.slice(400));
      assert.ok(Math.abs(level - 0.5 / Math.SQRT2) < 0.02, `a 1 kHz tone keeps its level (${level.toFixed(3)})`);
      const alias = rms(resample(rate, 12_000).slice(400));
      assert.ok(alias < 0.01, `a 12 kHz tone is filtered out instead of folding back as noise (${alias.toFixed(4)})`);
    });
  }
});

describe("Voice mode text", () => {
  it("cuts streamed text into whole sentences and keeps the unfinished tail", () => {
    assert.deepEqual(takeSentences("I found three. The best is in JVC! And"), {sentences: ["I found three.", "The best is in JVC!"], rest: "And"});
    assert.deepEqual(takeSentences("It costs 1.2 million"), {sentences: [], rest: "It costs 1.2 million"});
    assert.deepEqual(takeSentences("Two options\nFirst one"), {sentences: ["Two options"], rest: "First one"});
    assert.deepEqual(takeSentences('He said "yes." Then'), {sentences: ['He said "yes."'], rest: "Then"});
  });

  it("speaks no Markdown, links, record paths, table pipes or emoji", () => {
    assert.equal(speechText("**Two** matches: [Marina Gate](/listings/abc) 🏠"), "Two matches: Marina Gate");
    assert.equal(speechText("- First item"), "First item");
    assert.equal(speechText("See https://example.com/x now"), "See now");
    assert.equal(speechText("Open /properties/10000000-0000-4000-8000-000000000001 for details"), "Open for details");
    assert.equal(speechText("| JVC | 2 bed |\n|---|---|\n| Marina | 3 bed |"), "JVC, 2 bed, Marina, 3 bed");
    assert.equal(speechText("## Summary"), "Summary");
  });
});

describe("Voice mode state machine", () => {
  it("moves listening → thinking → speaking → listening and ignores out-of-order events", () => {
    assert.equal(nextVoiceState("idle", "START"), "listening");
    assert.equal(nextVoiceState("listening", "END_OF_TURN"), "thinking");
    assert.equal(nextVoiceState("thinking", "FIRST_AUDIO"), "speaking");
    assert.equal(nextVoiceState("speaking", "PLAYBACK_DONE"), "listening");
    assert.equal(nextVoiceState("speaking", "INTERRUPT"), "listening");
    assert.equal(nextVoiceState("thinking", "ANSWER_FAILED"), "listening");
    assert.equal(nextVoiceState("idle", "FIRST_AUDIO"), "idle");
    assert.equal(nextVoiceState("listening", "FIRST_AUDIO"), "listening");
    assert.equal(nextVoiceState("speaking", "END_OF_TURN"), "speaking");
    for (const state of ["listening", "thinking", "speaking"] as const) assert.equal(nextVoiceState(state, "STOP"), "idle");
  });

  it("interrupts an answer only for two or more spoken words", () => {
    assert.equal(isBargeIn("speaking", "wait"), false);
    assert.equal(isBargeIn("speaking", "wait stop"), true);
    assert.equal(isBargeIn("thinking", "actually show villas"), true);
    assert.equal(isBargeIn("listening", "show me villas"), false);
    assert.equal(isBargeIn("speaking", "wait ."), false, "punctuation is not a word");
  });

  it("removes hesitations from spoken questions but keeps real words", () => {
    assert.equal(cleanTranscript("Show me two bedroom near, uh, Dubai Marina."), "Show me two bedroom near Dubai Marina.");
    assert.equal(cleanTranscript("Uh, show me villas"), "Show me villas");
    assert.equal(cleanTranscript("um um find leads hmm"), "Find leads");
    assert.equal(cleanTranscript("Projects in Um Al Quwain"), "Projects in Um Al Quwain");
    assert.equal(cleanTranscript("Units in Umm Al Quwain"), "Units in Umm Al Quwain");
    assert.equal(cleanTranscript("Show the summary"), "Show the summary", "words containing um/uh are untouched");
    assert.equal(cleanTranscript("uh"), "");
  });

  it("never sends silence or noise read as punctuation as a question", () => {
    for (const transcript of ["", " ", ".", "...", "- ?"]) assert.equal(isQuestion(transcript), false, `ignores ${JSON.stringify(transcript)}`);
    for (const transcript of ["Fifty", "Show me units in JVC.", "2"]) assert.equal(isQuestion(transcript), true);
  });

  it("explains microphone problems in plain words", () => {
    assert.equal(microphoneErrorMessage(new DOMException("denied", "NotAllowedError")), "Microphone access is blocked. Allow it in your browser settings.");
    assert.match(microphoneErrorMessage(new DOMException("none", "NotFoundError")), /No microphone was found/);
    assert.match(microphoneErrorMessage(new Error("other")), /could not be started/);
  });
});

describe("Record cards", () => {
  const listing = (n: number) => ({
    listingId: ID(n), listingReference: `L-${n}`, listingLink: `/listings/${ID(n)}`, title: `Marina Gate ${n}`, purpose: "SALE",
    price: {amount: 1_200_000, currency: "AED", display: "AED 1,200,000", kind: "asking sale price"},
    property: {id: ID(100 + n), reference: `P-${n}`, link: `/properties/${ID(100 + n)}`, type: "Apartment", bedrooms: 2, location: {emirate: "Dubai", community: "Dubai Marina"}, project: "Marina Gate"},
  });

  it("builds listing, property, project and lead cards from presented tool data only", () => {
    const cards = recordCardsFor("searchProperties", {results: [listing(1)]});
    assert.deepEqual(cards, [{kind: "listing", id: ID(1), title: "Marina Gate 1", subtitle: "2 bed · Apartment · Dubai Marina, Dubai · Marina Gate", price: "AED 1,200,000", link: `/listings/${ID(1)}`, propertyId: ID(101),
      fields: {beds: "2 bed", type: "Apartment", location: "Dubai Marina, Dubai", project: "Marina Gate", status: null}}]);
    const property = recordCardsFor("searchProperties", {results: [{id: ID(2), reference: "P-2", link: `/properties/${ID(2)}`, type: "Villa", bedrooms: 0, location: {emirate: "Dubai", community: "JVC"},
      availability: "Available", referencePrice: {display: "AED 900,000"}}]});
    assert.equal(property[0].kind, "property");
    assert.equal(property[0].subtitle, "Studio · Villa · JVC, Dubai · Available");
    const project = recordCardsFor("searchProjects", {results: [{id: ID(3), name: "Creek Vista", link: `/projects/${ID(3)}`, developer: "Sobha", location: {emirate: "Dubai", area: "Business Bay"}, startingPrice: {display: "AED 1,000,000"}}]});
    assert.equal(project[0].price, "From AED 1,000,000");
    const lead = recordCardsFor("getLeadDetails", {id: ID(4), link: `/leads/${ID(4)}`, name: "Sara K", stage: "Viewing", wants: "Buy", preferredLocation: "JVC",
      budget: {from: "AED 1,000,000", to: "AED 1,500,000"}, phone: "+971500000000", email: "sara@example.com", notes: "private"});
    assert.deepEqual(Object.keys(lead[0]).sort(), ["fields", "id", "kind", "link", "price", "subtitle", "title"]);
    assert.deepEqual(lead[0].fields, {status: "Viewing", type: "Buy", location: "JVC"});
    assert.ok(!JSON.stringify(lead).includes("+971") && !JSON.stringify(lead).includes("@example.com") && !JSON.stringify(lead).includes("private"), "no contact details or notes");
    const match = recordCardsFor("getMatchingPropertiesForLead", {matches: [{property: listing(5).property, listing: {id: ID(5), link: `/listings/${ID(5)}`, title: "JVC 2 bed", price: {display: "AED 80,000"}}}]});
    assert.equal(match[0].link, `/listings/${ID(5)}`);
    assert.equal(match[0].propertyId, ID(105), "the listing's property, for its photo");
    assert.deepEqual(parseRecordCards(serializeRecordCards([...cards, ...match])), [...cards, ...match], "saved and read back whole");
    const {propertyId: _dropped, ...older} = match[0];
    assert.deepEqual(parseRecordCards(serializeRecordCards([older])), [older], "answers saved before still open");
  });

  it("shows a deal by its stage while open and by its outcome once closed, and never sends the card to a phone", () => {
    const deal = {id: ID(6), reference: "D-4F2A91C0", client: "Omar Haddad", property: "P-1 · Unit 5", kind: "Rental", status: "Open", stage: "Contract signed", price: {display: "AED 90,000"}, link: `/deals/${ID(6)}`};
    const [open] = recordCardsFor("searchDeals", {results: [deal]}), [won] = recordCardsFor("getDealDetails", {...deal, status: "Won"});
    assert.deepEqual([open.kind, open.title, open.fields.status, open.fields.location, open.price, open.link], ["deal", "D-4F2A91C0 · Omar Haddad", "Contract signed", "P-1 · Unit 5", "AED 90,000", `/deals/${ID(6)}`]);
    assert.equal(won.fields.status, "Won");
    assert.deepEqual(parseRecordCards(serializeRecordCards([open])), [open]);
    const [home] = recordCardsFor("searchProperties", {results: [listing(1)]});
    assert.deepEqual(phoneRecordCards([open, home]), [home]);
    assert.deepEqual(phoneEvent({type: "cards", cards: [open]}), {type: "cards", cards: []});
    assert.deepEqual(phoneEvent({type: "text", text: "x"}), {type: "text", text: "x"});
  });
  it("drops records without an internal record link, and tools without records give none", () => {
    assert.deepEqual(recordCardsFor("searchProperties", {results: [{...listing(1), listingLink: "https://evil.example/listings/x"}]}), []);
    assert.deepEqual(recordCardsFor("searchProperties", {results: [{...listing(1), listingLink: "javascript:alert(1)"}]}), []);
    assert.deepEqual(recordCardsFor("getDashboardSummary", {results: [listing(1)]}), []);
    assert.deepEqual(recordCardsFor("searchLeads", null), []);
  });

  it("caps and de-duplicates cards across tool calls", () => {
    const many = recordCardsFor("searchProperties", {results: Array.from({length: 10}, (_, index) => listing(index + 1))});
    assert.equal(many.length, MAX_RECORD_CARDS);
    const merged = mergeRecordCards(many.slice(0, 2), many.slice(1, 4));
    assert.deepEqual(merged.map(card => card.title), ["Marina Gate 1", "Marina Gate 2", "Marina Gate 3", "Marina Gate 4"]);
  });

  it("are streamed by the Copilot loop after a successful tool call", async () => {
    type BetaMessage = Anthropic.Beta.Messages.BetaMessage;
    const config = readAiConfig({ESTATEOS_AI_ENABLED: "true", ANTHROPIC_API_KEY: "sk-ant-api03-" + "x".repeat(40)});
    assert.ok(config.ok);
    const reply = (content: unknown[], stop: string) => ({id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-5", content, stop_reason: stop, stop_sequence: null,
      usage: {input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0}}) as unknown as BetaMessage;
    const steps = [reply([{type: "tool_use", id: "t1", name: "searchProperties", input: {community: "Dubai Marina"}}], "tool_use"), reply([{type: "text", text: "Two match.", citations: null}], "end_turn")];
    let call = 0;
    const createStream = (): ModelStream => {
      const step = steps[call++];
      const listeners: Array<(delta: string) => void> = [];
      return {on(_event, listener) { listeners.push(listener); return this; }, async finalMessage() {
        for (const block of step.content) if (block.type === "text") listeners.forEach(listener => listener(block.text));
        return step;
      }};
    };
    const fail = async () => { throw new Error("must not run"); };
    const handlers: ToolHandlers = {searchProperties: async () => ({data: {results: [listing(1), listing(2)]}, resultCount: 2}),
      getPropertyDetails: fail, searchProjects: fail, getProjectDetails: fail, searchLeads: fail, getLeadDetails: fail, getDashboardSummary: fail, getMatchingPropertiesForLead: fail, getLeadQualification: fail, searchDeals: fail, getDealDetails: fail};
    const events: CopilotEvent[] = [];
    const result = await runCopilotTurn({config: config.config, history: [], userMessage: "Marina listings", contextPrompt: "test", createStream,
      executeTool: createToolExecutor(handlers, {timeoutMs: 1000}), emit: event => events.push(event), signal: new AbortController().signal, mapError: mapAnthropicError});
    assert.equal(result.status, "SUCCEEDED");
    const cards = events.filter((event): event is Extract<CopilotEvent, {type: "cards"}> => event.type === "cards");
    assert.equal(cards.length, 1);
    assert.deepEqual(cards[0].cards.map((card: RecordCard) => card.title), ["Marina Gate 1", "Marina Gate 2"]);
    assert.equal(result.text, "Two match.", "cards never enter the saved answer text");
    assert.deepEqual(result.cards.map(card => card.title), ["Marina Gate 1", "Marina Gate 2"], "the turn returns them for saving");
  });

  it("are saved as JSON and re-checked when the conversation is loaded again", () => {
    const cards = recordCardsFor("searchProperties", {results: [listing(1), listing(2)]});
    assert.equal(serializeRecordCards([]), null);
    assert.deepEqual(parseRecordCards(serializeRecordCards(cards)), cards);
    const tampered = JSON.stringify([{...cards[0], link: "https://evil.example/x"}, {...cards[1], kind: "admin"}, cards[1], "x", null]);
    assert.deepEqual(parseRecordCards(tampered).map(card => card.title), ["Marina Gate 2"], "external links and unknown kinds are dropped");
    assert.deepEqual(parseRecordCards("not json"), []);
    assert.deepEqual(parseRecordCards(JSON.stringify({a: 1})), []);
    assert.equal(parseRecordCards(JSON.stringify(Array.from({length: 30}, () => cards[0]))).length, MAX_RECORD_CARDS);
  });
});

describe("CSRF tokens for voice mode", () => {
  it("lets concurrent requests share one token and recovers once if the cookie was replaced", async () => {
    // A fake server: like /api/auth/csrf, each token request replaces the cookie; POSTs succeed only with the current one.
    let cookie = "";
    let issued = 0;
    const csrfFetches: number[] = [];
    const accepted: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/auth/csrf") {
        await new Promise(resolve => setTimeout(resolve, 5));
        cookie = `token-${++issued}`;
        csrfFetches.push(issued);
        return new Response(JSON.stringify({csrfToken: cookie}), {status: 200});
      }
      const header = new Headers(init?.headers).get("X-CSRF-Token");
      if (header !== cookie) return new Response(JSON.stringify({error: {code: "INVALID_CSRF", message: "Your security token has expired."}}), {status: 403});
      accepted.push(url);
      return new Response(JSON.stringify({data: {token: "provider-token"}}), {status: 200});
    }) as typeof fetch;
    try {
      const {getVoiceToken} = await import("../src/modules/ai/client");
      // Voice mode asks for the next speech token while sending a question: both must pass.
      await Promise.all([getVoiceToken("tts", "org"), getVoiceToken("deepgram", "org"), getVoiceToken("tts", "org")]);
      assert.equal(accepted.length, 3);
      assert.equal(csrfFetches.length, 1, "one token fetch shared by concurrent requests");
      // Another part of the page replaced the cookie: one retry with a fresh token, then success.
      cookie = "rotated-elsewhere";
      await getVoiceToken("tts", "org");
      assert.equal(accepted.length, 4);
      assert.equal(csrfFetches.length, 2);
    } finally {
      globalThis.fetch = original;
    }
  });
});
