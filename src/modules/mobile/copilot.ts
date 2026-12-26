import { z } from "zod";

/**
 * The AI Copilot on the phone (docs/MOBILE_APP.md#ai-copilot-m6): the web Copilot's own endpoints
 * (POST /api/ai/chat streamed as newline-delimited JSON, the conversation list and history, and the
 * status), parsed with these schemas. They mirror src/modules/ai/protocol.ts and tools/cards.ts;
 * tests/mobile-copilot.test.ts fails to compile if the two drift apart.
 */

const id = z.string().min(1);

export const recordCardSchema = z.object({
  kind: z.enum(["property", "listing", "project", "lead"]),
  id,
  title: z.string(),
  subtitle: z.string().nullable(),
  price: z.string().nullable(),
  link: z.string(),
  /** Listings only: the property behind it, for its photo. Older answers do not name it. */
  propertyId: z.string().optional(),
  fields: z.object({
    type: z.string().nullable().optional(),
    beds: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    project: z.string().nullable().optional(),
    developer: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
  }),
});
export type CopilotCard = z.infer<typeof recordCardSchema>;

/** One line of the chat stream. */
export const chatStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), requestId: z.string(), conversationId: z.string(), isNew: z.boolean() }),
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("tool"), id: z.string(), label: z.string(), state: z.enum(["running", "done", "failed"]) }),
  z.object({ type: z.literal("cards"), cards: z.array(recordCardSchema) }),
  z.object({ type: z.literal("done"), conversationId: z.string(), title: z.string().nullable(), saved: z.literal(true), usage: z.object({ inputTokens: z.number(), outputTokens: z.number() }) }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string(), retryable: z.boolean(), partialTextShown: z.boolean() }),
]);
export type CopilotStreamEvent = z.infer<typeof chatStreamEventSchema>;

/**
 * Splits a buffer into complete NDJSON lines and parses each with the schema; an unexpected line
 * is skipped, never trusted. Returns the unfinished remainder for the next chunk.
 */
export function decodeCopilotLines(buffer: string): { events: CopilotStreamEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: CopilotStreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const parsed = chatStreamEventSchema.safeParse(JSON.parse(line));
      if (parsed.success) events.push(parsed.data);
    } catch {
      // A malformed line is ignored, as on the web.
    }
  }
  return { events, rest };
}

/** GET /api/ai/status: whether the Copilot is on for this environment, and this month's allowance. */
export const copilotStatusSchema = z.object({
  enabled: z.boolean(),
  /** Why it is off, in plain words (only when disabled). */
  message: z.string().optional(),
  maxInputChars: z.number().int().positive().optional(),
  usage: z.object({
    user: z.object({ used: z.number(), limit: z.number() }),
    organization: z.object({ used: z.number(), limit: z.number() }),
  }).optional(),
  /** Whether voice mode is set up on the server (never which key is missing). */
  voice: z.object({ enabled: z.boolean() }).optional(),
});
export type CopilotStatus = z.infer<typeof copilotStatusSchema>;

/** GET /api/ai/conversations: the member's own conversations, most recent first. */
export const copilotConversationsSchema = z.object({
  conversations: z.array(z.object({ id, title: z.string(), messageCount: z.number().int(), lastMessageAt: z.string() })),
  total: z.number().int(),
  hasNext: z.boolean(),
});
export type CopilotConversations = z.infer<typeof copilotConversationsSchema>;

/** GET /api/ai/conversations/[id]: one conversation's messages, oldest first. */
export const copilotConversationSchema = z.object({
  conversation: z.object({ id, title: z.string() }),
  messages: z.array(z.object({
    id,
    role: z.enum(["USER", "ASSISTANT"]),
    content: z.string(),
    cards: z.array(recordCardSchema),
    createdAt: z.string(),
  })),
});
export type CopilotConversation = z.infer<typeof copilotConversationSchema>;

/** The phone's screen for a card's record: leads and properties open in the app; listings and projects stay on the web. */
export type CardRoute =
  | { pathname: "/lead/[leadId]"; params: { leadId: string } }
  | { pathname: "/property/[propertyId]"; params: { propertyId: string } };

export function cardRoute(card: Pick<CopilotCard, "kind" | "link">): CardRoute | null {
  const lead = /^\/leads\/([0-9a-f-]{36})$/.exec(card.link);
  if (card.kind === "lead" && lead) return { pathname: "/lead/[leadId]", params: { leadId: lead[1]! } };
  const property = /^\/properties\/([0-9a-f-]{36})$/.exec(card.link);
  if (card.kind === "property" && property) return { pathname: "/property/[propertyId]", params: { propertyId: property[1]! } };
  return null;
}

/** Suggestions for an empty chat, from the questions the Copilot is built for (docs/AI_COPILOT.md). */
export const COPILOT_STARTERS = [
  "Summarize today's lead follow-ups",
  "Show my overdue high-priority leads",
  "Find 2-bedroom apartments in Dubai Marina under AED 2.5 million",
  "How many qualified leads do we have?",
] as const;
