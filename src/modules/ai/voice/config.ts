/**
 * Copilot voice mode settings. The two API keys are server secrets and never
 * leave the server: the browser only ever receives short-lived tokens. The
 * voice ID is not secret. Voice mode is offered only when all three are set.
 */

export const DEEPGRAM_GRANT_URL = "https://api.deepgram.com/v1/auth/grant";
export const ELEVENLABS_TOKEN_URL = "https://api.elevenlabs.io/v1/single-use-token/tts_websocket";
/** ElevenLabs Flash: the low-latency text-to-speech model. */
export const ELEVENLABS_MODEL_ID = "eleven_flash_v2_5";
/** Seconds a Deepgram token stays usable; it only has to be valid when the socket opens. */
export const DEEPGRAM_TOKEN_TTL_SECONDS = 30;

export interface VoiceConfig { deepgramApiKey: string; elevenLabsApiKey: string; voiceId: string }

type Env = Record<string, string | undefined>;

export function readVoiceConfig(env: Env): {ok: true; config: VoiceConfig} | {ok: false; missing: string[]} {
  const deepgramApiKey = env.DEEPGRAM_API_KEY?.trim() ?? "";
  const elevenLabsApiKey = env.ELEVENLABS_API_KEY?.trim() ?? "";
  const voiceId = env.ELEVENLABS_VOICE_ID?.trim() ?? "";
  const missing = [
    ...(deepgramApiKey ? [] : ["DEEPGRAM_API_KEY"]),
    ...(elevenLabsApiKey ? [] : ["ELEVENLABS_API_KEY"]),
    ...(/^[A-Za-z0-9]{8,64}$/.test(voiceId) ? [] : ["ELEVENLABS_VOICE_ID"]),
  ];
  return missing.length ? {ok: false, missing} : {ok: true, config: {deepgramApiKey, elevenLabsApiKey, voiceId}};
}

/**
 * Deepgram Flux socket for 16 kHz mono 16-bit audio; the token goes in as a WebSocket subprotocol.
 * Keyterms (repeated `keyterm` parameters) help it recognise the company's names.
 */
export function deepgramFluxUrl(keyterms: readonly string[] = []) {
  // End of turn, tuned for a quick reply (Deepgram's documented ranges):
  // - eot_threshold 0.7 (the default): how sure Flux must be that the question is finished.
  // - eager_eot_threshold 0.5: Flux also says early when the question is probably finished; the engine starts
  //   the answer then, holds it silently and shows it only once EndOfTurn confirms the same words (TurnResumed
  //   cancels it), so answers start sooner without changing what is answered.
  // - eot_timeout_ms 3000 (default 5000): the longest silence before the turn is ended anyway.
  const query = new URLSearchParams({model: "flux-general-en", encoding: "linear16", sample_rate: "16000", eot_threshold: "0.7", eager_eot_threshold: "0.5", eot_timeout_ms: "3000"});
  for (const term of keyterms) query.append("keyterm", term);
  return `wss://api.deepgram.com/v2/listen?${query}`;
}

/** ElevenLabs streaming text-to-speech socket returning raw 24 kHz 16-bit audio. */
export function elevenLabsStreamUrl(voiceId: string, token: string) {
  // inactivity_timeout: CRM lookups between sentences can pause the text for a while (default 20 s, max 180 s).
  const query = new URLSearchParams({model_id: ELEVENLABS_MODEL_ID, output_format: "pcm_24000", auto_mode: "true", inactivity_timeout: "120", single_use_token: token});
  return `wss://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream-input?${query}`;
}
