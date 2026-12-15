import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mobileConversationSchema, mobileInboxListSchema, mobileMessagesSchema, sendNowMessage, sendNowOutcomeSchema,
  toMobileConversation, toMobileInboxList, toMobileMessages,
} from "../src/modules/mobile/inbox";

const company = "11111111-1111-4111-8111-111111111111";
const row = {
  id: "aaaaaaaabbbb4ccc8dddeeeeeeeeeeee", channel: "WHATSAPP", customerIdentity: "+971501234567", customerName: "Omar", subject: null,
  status: "OPEN", priority: "NORMAL", lastMessageAt: "2026-12-09T10:00:00.000Z", lastMessagePreview: "Is the villa still available?", unreadCount: 2,
  optedOut: false, adHeadline: " Marina villas ", contact: { id: "77777777-7777-4777-8777-777777777777", fullName: "Omar Haddad" },
  lead: { id: "33333333333343338333333333333333", fullName: "Omar Haddad" }, assignedMembership: { id: "44444444-4444-4444-8444-444444444444", userProfile: { displayName: "Aisha Rahman" } },
};

test("GET /api/mobile/inbox matches the app's schema, with dashed IDs and the contact's name first", () => {
  const view = toMobileInboxList(company, { conversations: [row, { ...row, id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", contact: null, customerName: "  ", lead: null, assignedMembership: null }], nextCursor: "abc", view: "MINE", role: "AGENT" });
  assert.deepEqual(mobileInboxListSchema.parse(view), view);
  const [first, second] = view.conversations;
  assert.equal(first?.id, "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
  assert.equal(first?.title, "Omar Haddad");
  assert.equal(first?.lead?.id, "33333333-3333-4333-8333-333333333333");
  assert.equal(first?.adHeadline, "Marina villas");
  assert.equal(second?.title, "+971501234567", "with no contact and no name, the number is the title");
  assert.equal(second?.assignee, null);
  assert.equal(first?.needsMatching, false);
  assert.equal(second?.needsMatching, true, "no lead and no contact: Needs matching");
});

test("GET /api/mobile/inbox/[id] carries the web reply panel's rules and counts unsent replies", () => {
  const view = toMobileConversation(company, {
    ...row, revision: 4, simulated: false, channelConnectionId: "99999999-9999-4999-8999-999999999999", lead: { ...row.lead, status: "QUALIFIED" }, channelConnection: { displayName: "Sales WhatsApp" },
    serviceWindow: { open: false, closesAt: "2026-12-08T10:00:00.000Z" },
    permissions: { me: "44444444444444448444444444444444", assignOthers: false, takeForSelf: true, statuses: ["PENDING", "RESOLVED", "CLOSED"] },
    notes: [{ id: "cccccccccccc4ccc8ccccccccccccccc", body: "Prefers calls after 6 PM", createdAt: "2026-12-09T08:00:00.000Z", author: { displayName: "Aisha Rahman" } }],
  }, {
    sendMode: "WHATSAPP", approvalRequired: true, templateOnly: true, sendingNote: "WhatsApp (test mode)", mediaAllowed: true,
    replies: [{ stage: "PENDING_APPROVAL" }, { stage: "SENT" }, { stage: "FAILED" }, { stage: "CANCELLED" }],
  });
  assert.deepEqual(mobileConversationSchema.parse(view), view);
  assert.equal(view.permissions.me, "44444444-4444-4444-8444-444444444444");
  assert.equal(view.composer.templateOnly, true);
  assert.equal(view.composer.templates, true, "a real WhatsApp conversation on a channel can send templates");
  assert.equal(view.composer.media, true, "files follow the web's own rule (listReplies' mediaAllowed)");
  assert.equal(view.openReplies, 2, "waiting for approval and failed replies are open; sent and cancelled are done");
  assert.equal(view.conversation.channelName, "Sales WhatsApp");
  assert.deepEqual(view.notes, [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", body: "Prefers calls after 6 PM", createdAt: "2026-12-09T08:00:00.000Z", author: "Aisha Rahman" }]);
});

test("messages hide redacted text and keep only what the app shows of attachments", () => {
  const view = toMobileMessages({
    earlierCursor: null,
    messages: [
      { id: "m1", direction: "INBOUND", messageType: "TEXT", content: "Hello", deliveryStatus: "RECEIVED", createdAt: "2026-12-09T09:00:00.000Z", attachments: [] },
      { id: "m2", direction: "OUTBOUND", messageType: "TEXT", content: "secret", contentRedactedAt: "2026-12-09T09:30:00.000Z", deliveryStatus: "READ", createdAt: "2026-12-09T09:10:00.000Z", author: { displayName: "Aisha" }, attachments: [] },
      { id: "m3", direction: "INBOUND", messageType: "DOCUMENT", content: null, contentHtmlBytes: 0, deliveryStatus: "RECEIVED", createdAt: "2026-12-09T09:20:00.000Z",
        attachments: [{ id: "a1", fileName: "floor-plan.pdf", mimeType: "application/pdf", sizeBytes: 1200, available: true, downloading: false, storagePath: "orgs/x/y" } as never] },
    ],
  });
  assert.deepEqual(mobileMessagesSchema.parse(view), view);
  assert.equal(view.messages[1]?.text, null);
  assert.equal(view.messages[1]?.redacted, true);
  assert.equal(view.messages[1]?.author, "Aisha");
  assert.ok(!JSON.stringify(view).includes("orgs/x/y"), "storage paths stay on the server");
  assert.equal(view.messages[2]?.attachments[0]?.mediaError, null);
});

test("Send outcomes read like the web's", () => {
  assert.equal(sendNowMessage(sendNowOutcomeSchema.parse({ id: "r1", outcome: "SENT", messageId: "m1" }), "WHATSAPP").message, "Sent on WhatsApp.");
  assert.equal(sendNowMessage({ outcome: "PENDING_APPROVAL" }, "EMAIL").tone, "success");
  const blocked = sendNowMessage({ outcome: "NEEDS_CHANGES", problems: [{ message: "Too long.", blocksApproval: false }, { message: "The customer opted out.", blocksApproval: true }] }, "WHATSAPP");
  assert.equal(blocked.message, "Not sent: The customer opted out. It is kept in Replies on the web.");
  assert.equal(sendNowMessage({ outcome: "FAILED", reason: "Meta refused it." }, "WHATSAPP").tone, "error");
});

test("assignment confirmations and the assignee list read like the web's", async () => {
  const { assignmentMessage, inboxAssigneesSchema } = await import("../src/modules/mobile/inbox");
  assert.equal(assignmentMessage(null, "me"), "Conversation unassigned.");
  assert.equal(assignmentMessage("me", "me"), "Assigned to you.");
  assert.equal(assignmentMessage("someone", "me"), "Conversation assigned.");
  assert.deepEqual(inboxAssigneesSchema.parse([{ id: "m1", name: "Sam", role: "AGENT", email: "dropped@example.test" }]), [{ id: "m1", name: "Sam", role: "AGENT" }]);
});

test("linking reads like the web: whether the sender's number or email is on the customer's record", async () => {
  const { linkMessage, linkResultSchema } = await import("../src/modules/mobile/inbox");
  assert.equal(linkMessage(linkResultSchema.parse({ id: "c", identityMatches: true, sourceAdded: false }), true), "Linked; the sender's number or email matches this customer.");
  assert.match(linkMessage({ identityMatches: false }, true), /check it is the same person/);
  assert.equal(linkMessage({ identityMatches: false }, false), "Unlinked.");
});

test("templates: the channel's list parses with the app's schema, and quick fills never offer a number as a name", async () => {
  const { conversationTemplatesSchema, templateQuickFills } = await import("../src/modules/mobile/inbox");
  const { normalizeTemplate, renderTemplate, templateValueProblems } = await import("../src/modules/inbox/whatsapp-templates");
  const template = normalizeTemplate({ name: "viewing_reminder", language: "en_US", status: "APPROVED", category: "UTILITY",
    components: [{ type: "BODY", text: "Hi {{1}}, your viewing at {{2}} is confirmed.", example: { body_text: [["Omar", "Marina Gate"]] } }, { type: "FOOTER", text: "EstateOS" }] });
  assert.ok(template);
  const view = { templates: [template], others: [{ name: "promo_video", language: "en", status: "APPROVED", reason: "It has a location header, which EstateOS cannot send yet." }] };
  assert.deepEqual(conversationTemplatesSchema.parse(view), view);
  assert.deepEqual(templateValueProblems(template, { "BODY:1": "Omar" }), { "BODY:2": "Fill this in." });
  assert.equal(renderTemplate(template, { "BODY:1": "Omar", "BODY:2": "Marina Gate" }).text, "Hi Omar, your viewing at Marina Gate is confirmed.\n\nEstateOS");

  assert.deepEqual(templateQuickFills({ customerName: "Omar Haddad", memberName: "Aisha Rahman", companyName: "ProPixel" }).map(fill => fill.value), ["Omar Haddad", "Omar", "Aisha Rahman", "ProPixel"]);
  assert.deepEqual(templateQuickFills({ customerName: "+971 50 123 4567", memberName: null, companyName: "ProPixel" }).map(fill => fill.label), ["Company"]);
});

test("simulated and website conversations never offer templates", () => {
  const detail = (overrides: Record<string, unknown>) => toMobileConversation(company, {
    ...row, revision: 1, simulated: false, channelConnectionId: "99999999-9999-4999-8999-999999999999", lead: null, serviceWindow: null,
    permissions: { me: "m", assignOthers: true, takeForSelf: false, statuses: [] }, notes: [], ...overrides,
  }, { sendMode: "SIMULATOR", approvalRequired: false, templateOnly: false, sendingNote: "", mediaAllowed: false, replies: [] });
  assert.equal(detail({ simulated: true }).composer.templates, false);
  assert.equal(detail({ channel: "WEBSITE" }).composer.templates, false);
  assert.equal(detail({ channelConnectionId: null }).composer.templates, false);
});

test("files: WhatsApp's limits per kind are checked before anything is uploaded", async () => {
  const { whatsappMediaKind, mediaCaption, MAX_CAPTION_CHARS } = await import("../src/modules/inbox/outbound-media");
  assert.deepEqual(whatsappMediaKind({ mimeType: "image/jpeg" }, 2 * 1024 * 1024), { ok: true, kind: "IMAGE" });
  assert.match((whatsappMediaKind({ mimeType: "image/jpeg" }, 6 * 1024 * 1024) as { message: string }).message, /at most 5 MB/);
  assert.match((whatsappMediaKind({ mimeType: "image/webp" }, 1000) as { message: string }).message, /JPEG or PNG/);
  assert.deepEqual(whatsappMediaKind({ mimeType: "application/pdf" }, 20 * 1024 * 1024), { ok: true, kind: "DOCUMENT" });
  assert.equal(mediaCaption("x".repeat(MAX_CAPTION_CHARS + 1)).ok, false);
});
