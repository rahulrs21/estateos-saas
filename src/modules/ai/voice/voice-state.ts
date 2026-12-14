/** What voice mode is doing; the orb and the overlay show it. */
export type VoiceState = "idle" | "listening" | "thinking" | "speaking";

/**
 * The voice session's state machine:
 *   idle → listening (session started)
 *   listening → thinking (end of the user's turn)
 *   thinking → speaking (first audio of the answer)
 *   speaking → listening (playback finished, or the user interrupted)
 *   thinking → listening (interrupted, or the answer failed)
 *   any → idle (ended or failed)
 * Events that make no sense in the current state are ignored.
 */
export type VoiceEvent = "START" | "END_OF_TURN" | "FIRST_AUDIO" | "PLAYBACK_DONE" | "INTERRUPT" | "ANSWER_FAILED" | "STOP";

export function nextVoiceState(state: VoiceState, event: VoiceEvent): VoiceState {
  switch (event) {
    case "START": return state === "idle" ? "listening" : state;
    case "END_OF_TURN": return state === "listening" ? "thinking" : state;
    case "FIRST_AUDIO": return state === "thinking" ? "speaking" : state;
    case "PLAYBACK_DONE": return state === "speaking" ? "listening" : state;
    case "INTERRUPT":
    case "ANSWER_FAILED": return state === "thinking" || state === "speaking" ? "listening" : state;
    case "STOP": return "idle";
  }
}

/**
 * Barge-in: while the Copilot is thinking or speaking, a new turn interrupts it
 * only once the user has said at least two words, so a cough or the speaker's
 * own echo does not cut the answer off.
 */
/** Words that contain a letter or digit ("." or "-" alone is not a word). */
function spokenWords(transcript: string) {
  return transcript.trim().split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word));
}

export function isBargeIn(state: VoiceState, transcript: string) {
  return (state === "thinking" || state === "speaking") && spokenWords(transcript).length >= 2;
}

/**
 * Hesitations ("uh", "um", "hmm") removed from a spoken question before it is
 * sent and saved: "near, uh, Dubai Marina" becomes "near Dubai Marina".
 * "Um Al Quwain" (the emirate) is kept.
 */
const FILLER = /(^|,?\s+|,)(?:uh+|uhm+|um+|erm+|hm+)(?!\s+al\b)(?=[\s,.!?]|$),?/gi;

export function cleanTranscript(transcript: string) {
  // A comma before the hesitation goes with it ("near, uh, Dubai" → "near Dubai").
  const cleaned = transcript.replace(FILLER, (_match, before: string) => before.includes(",") ? "" : before)
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/,{2,}/g, ",")
    .replace(/^[\s,]+/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : cleaned;
}

/** A finished turn is sent to the Copilot only if it contains at least one real word (not silence read as "."). */
export function isQuestion(transcript: string) {
  return spokenWords(transcript).length > 0;
}

/** Spoken and shown when voice mode ends on its own. */
export const VOICE_LIMITS = {
  /** Listening this long without hearing a word ends the session. */
  silenceMs: 60_000,
  /** The longest a session may run. */
  sessionMs: 15 * 60_000,
} as const;

/** Safe, short messages for the overlay. */
export function microphoneErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access is blocked. Allow it in your browser settings.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found. Connect one and try again.";
  if (name === "NotReadableError" || name === "AbortError") return "The microphone is being used by another app. Close it and try again.";
  return "The microphone could not be started. Try again.";
}
