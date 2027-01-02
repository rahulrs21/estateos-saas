import assert from "node:assert/strict";
import { test } from "node:test";
import type { z } from "zod";
import { encodeEvent, type PhoneStreamEvent } from "../src/modules/ai/protocol";
import type { PhoneRecordCard } from "../src/modules/ai/tools/cards";
import { cardRoute, chatStreamEventSchema, decodeCopilotLines, recordCardSchema } from "../src/modules/mobile/copilot";

// Compile-time guard: what the server sends to phones must fit the app's schemas. Deal cards stay on the web, because installed apps refuse them.
const eventFits = (event: PhoneStreamEvent): z.input<typeof chatStreamEventSchema> => event;
const cardFits = (card: PhoneRecordCard): z.input<typeof recordCardSchema> => card;
void eventFits; void cardFits;

const lead = "33333333-3333-4333-8333-333333333333";
const card: PhoneRecordCard = { kind: "lead", id: lead, title: "Omar Haddad", subtitle: "Qualified · Buy", price: "AED 2,000,000", link: `/leads/${lead}`, fields: { status: "Qualified", type: "Buy" } };

test("the phone reads the web's chat stream, across chunk boundaries, and skips what it does not understand", () => {
  const stream = [
    encodeEvent({ type: "start", requestId: "r1", conversationId: "c1", isNew: true }),
    encodeEvent({ type: "tool", id: "t1", label: "Searching leads", state: "running" }),
    encodeEvent({ type: "text", text: "You have " }),
    "{not json}\n",
    JSON.stringify({ type: "surprise", value: 1 }) + "\n",
    encodeEvent({ type: "cards", cards: [card] }),
    encodeEvent({ type: "done", conversationId: "c1", title: "Follow-ups", saved: true, usage: { inputTokens: 10, outputTokens: 5 } }),
  ].join("");
  const cut = 57;
  const first = decodeCopilotLines(stream.slice(0, cut));
  const second = decodeCopilotLines(first.rest + stream.slice(cut));
  const types = [...first.events, ...second.events].map(event => event.type);
  assert.deepEqual(types, ["start", "tool", "text", "cards", "done"]);
  assert.equal(second.rest, "");
});

test("errors arrive with whether a retry can help", () => {
  const { events } = decodeCopilotLines(encodeEvent({ type: "error", code: "AI_QUOTA_EXCEEDED", message: "This month's allowance is used up.", retryable: false, partialTextShown: false }));
  assert.equal(events[0]?.type, "error");
});

test("lead and property cards open on the phone; listings and projects stay on the web", () => {
  assert.deepEqual(cardRoute(card), { pathname: "/lead/[leadId]", params: { leadId: lead } });
  assert.deepEqual(cardRoute({ kind: "property", link: `/properties/${lead}` }), { pathname: "/property/[propertyId]", params: { propertyId: lead } });
  assert.equal(cardRoute({ kind: "listing", link: `/listings/${lead}` }), null);
  assert.equal(cardRoute({ kind: "property", link: `/leads/${lead}` }), null, "the link must match the kind");
  assert.equal(cardRoute({ kind: "lead", link: "/leads/not-a-uuid" }), null);
});
