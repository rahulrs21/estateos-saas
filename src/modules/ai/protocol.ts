import { phoneRecordCards, type PhoneRecordCard, type RecordCard } from "./tools/cards";

/**
 * Newline-delimited JSON events streamed by POST /api/ai/chat. The browser
 * receives answer text, tool progress labels, record cards (a short allowlisted
 * subset: title, facts, price label, link) and outcomes only: never tool
 * arguments, full tool results, thinking or provider error details.
 */
export type ChatStreamEvent =
  | {type: "start"; requestId: string; conversationId: string; isNew: boolean}
  | {type: "text"; text: string}
  | {type: "tool"; id: string; label: string; state: "running" | "done" | "failed"}
  /** All record cards so far for this answer (replaces the previous list). */
  | {type: "cards"; cards: RecordCard[]}
  | {type: "done"; conversationId: string; title: string | null; saved: true; usage: {inputTokens: number; outputTokens: number}}
  | {type: "error"; code: string; message: string; retryable: boolean; partialTextShown: boolean};

/** The stream as an installed phone app understands it: without cards of a kind it does not know. */
export type PhoneStreamEvent = Exclude<ChatStreamEvent, {type: "cards"}> | {type: "cards"; cards: PhoneRecordCard[]};
export const phoneEvent = (event: ChatStreamEvent): PhoneStreamEvent => event.type === "cards" ? {type: "cards", cards: phoneRecordCards(event.cards)} : event;

export function encodeEvent(event: ChatStreamEvent) {
  return `${JSON.stringify(event)}\n`;
}

/** Parse complete lines from a buffer; returns parsed events and the unfinished remainder. */
export function decodeEvents(buffer: string): {events: ChatStreamEvent[]; rest: string} {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: ChatStreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line) as ChatStreamEvent); } catch { /* ignore a malformed line */ }
  }
  return {events, rest};
}
