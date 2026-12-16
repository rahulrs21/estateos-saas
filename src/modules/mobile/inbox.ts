import { z } from "zod";

import { canonicalUuid as canonical } from "../organizations/server/identifiers";
import { CONVERSATION_STATUSES, DELIVERY_STATUSES, INBOX_CHANNELS, INBOX_VIEWS, MESSAGE_TYPES, PRIORITIES } from "../inbox/model";
import { COMPANY_ROLES } from "./api";

/**
 * The inbox shapes the mobile app reads (GET /api/mobile/inbox, /api/mobile/inbox/[conversationId]
 * and its /messages). The server builds them from the web inbox's own reads, which run as the
 * signed-in member so the database applies the visibility rule; the app parses them with these
 * schemas. Replies, read marks and other changes go through /api/inbox/... like the web.
 */

const id = z.string().min(1);
const text = z.string().nullable();
const count = z.number().int().nonnegative();
const member = z.object({ id, name: z.string() });

/** Mobile inbox views: the segments (All, Mine, Unassigned) and the Filter menu's (the rest). */
export const MOBILE_INBOX_VIEWS = ["ALL", "UNREAD", "MINE", "UNASSIGNED", "NEEDS_MATCHING", "OPEN", "PENDING", "RESOLVED"] as const satisfies readonly (typeof INBOX_VIEWS)[number][];

export const mobileConversationSummarySchema = z.object({
  id,
  channel: z.enum(INBOX_CHANNELS),
  /** The contact's name, else the name the customer gave, else their number or address. */
  title: z.string(),
  customerIdentity: z.string(),
  subject: text,
  status: z.enum(CONVERSATION_STATUSES),
  priority: z.enum(PRIORITIES),
  lastMessageAt: z.string(),
  preview: text,
  unreadCount: count,
  optedOut: z.boolean(),
  assignee: member.nullable(),
  lead: z.object({ id, name: z.string() }).nullable(),
  /** The ad the customer came from, when a click-to-WhatsApp ad started it. */
  adHeadline: text,
  /** Linked to neither a lead nor a contact yet ("Needs matching"). Added 2026-12-15. */
  needsMatching: z.boolean().optional().default(false),
});
export type MobileConversationSummary = z.infer<typeof mobileConversationSummarySchema>;

export const mobileInboxListSchema = z.object({
  companyId: id,
  view: z.enum(INBOX_VIEWS),
  role: z.enum(COMPANY_ROLES),
  conversations: z.array(mobileConversationSummarySchema),
  /** Opaque; pass it back as `cursor` for the next page. Null on the last page. */
  nextCursor: text,
});
export type MobileInboxList = z.infer<typeof mobileInboxListSchema>;

export const mobileConversationSchema = z.object({
  companyId: id,
  conversation: mobileConversationSummarySchema.extend({
    revision: z.number().int(),
    contact: z.object({ id, name: z.string() }).nullable(),
    lead: z.object({ id, name: z.string(), status: z.string() }).nullable(),
    channelName: text,
    /** WhatsApp only: free-form replies are allowed until 24 hours after the customer's last message. */
    serviceWindow: z.object({ open: z.boolean(), closesAt: text }).nullable(),
  }),
  permissions: z.object({
    me: id,
    assignOthers: z.boolean(),
    takeForSelf: z.boolean(),
    statuses: z.array(z.enum(CONVERSATION_STATUSES)),
  }),
  /** What the message box may do, decided by the server as for the web's reply panel. */
  composer: z.object({
    /** WHATSAPP, EMAIL or SIMULATOR when replies can leave EstateOS; null when they cannot. */
    sendMode: text,
    approvalRequired: z.boolean(),
    /** Outside WhatsApp's 24-hour window only an approved template can go. */
    templateOnly: z.boolean(),
    /** Approved WhatsApp templates can be sent here (a real WhatsApp conversation on a connected channel). */
    templates: z.boolean(),
    /** A photo, video or document can be sent here (real WhatsApp conversations, within the 24-hour window). */
    media: z.boolean(),
    note: z.string(),
  }),
  /** Replies not yet sent (drafts, waiting for approval, failed), which are handled on the web for now. */
  openReplies: count,
  /** Internal notes, newest first (the latest 50); never sent to the customer. */
  notes: z.array(z.object({ id, body: z.string(), createdAt: z.string(), author: text })),
});
export type MobileConversation = z.infer<typeof mobileConversationSchema>;

export const mobileMessageSchema = z.object({
  id,
  direction: z.enum(["INBOUND", "OUTBOUND"]),
  type: z.enum(MESSAGE_TYPES),
  /** Null when there is no text, or when it was removed under the company's retention rules. */
  text,
  redacted: z.boolean(),
  /** Email: the message also has an HTML version, which the web shows. */
  hasHtml: z.boolean(),
  deliveryStatus: z.enum(DELIVERY_STATUSES),
  createdAt: z.string(),
  /** The member who sent an outbound message. */
  author: text,
  attachments: z.array(z.object({
    id,
    fileName: z.string(),
    mimeType: z.string(),
    sizeBytes: count,
    available: z.boolean(),
    downloading: z.boolean(),
    /** Why a WhatsApp file was not stored (it is then not available). */
    mediaError: text,
  })),
});
export type MobileMessage = z.infer<typeof mobileMessageSchema>;

export const mobileMessagesSchema = z.object({
  /** Oldest first, up to 30. */
  messages: z.array(mobileMessageSchema),
  /** Pass back as `cursor` for older messages; null at the start of the conversation. */
  earlierCursor: text,
});
export type MobileMessages = z.infer<typeof mobileMessagesSchema>;

/** POST /api/inbox/conversations/[id]/replies/send-now: what happened to the reply. */
export const sendNowOutcomeSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("SENT") }),
  z.object({ outcome: z.literal("PENDING_APPROVAL") }),
  z.object({ outcome: z.literal("NEEDS_CHANGES"), problems: z.array(z.object({ message: z.string(), blocksApproval: z.boolean() })) }),
  z.object({ outcome: z.enum(["FAILED", "NOT_SENT"]), reason: z.string() }),
]);
export type SendNowOutcome = z.infer<typeof sendNowOutcomeSchema>;

/** What to tell the member after Send, in the web's words. */
export function sendNowMessage(outcome: SendNowOutcome, sendMode: string | null): { tone: "success" | "error"; message: string } {
  switch (outcome.outcome) {
    case "SENT": return { tone: "success", message: sendMode === "WHATSAPP" ? "Sent on WhatsApp." : sendMode === "EMAIL" ? "Email sent." : "Sent to the simulated conversation." };
    case "PENDING_APPROVAL": return { tone: "success", message: "Sent for approval. It goes out when an owner, administrator or manager approves it." };
    case "NEEDS_CHANGES": return { tone: "error", message: `Not sent: ${outcome.problems.find(problem => problem.blocksApproval)?.message ?? "the reply needs changes."} It is kept in Replies on the web.` };
    default: return { tone: "error", message: `Not sent: ${outcome.reason} It is kept in Replies on the web.` };
  }
}

// --- Building the views (server side, from the web inbox's reads) ---------------------------

interface ConversationRow {
  id: string;
  channel: string;
  customerIdentity: string;
  customerName?: string | null;
  subject?: string | null;
  status: string;
  priority: string;
  lastMessageAt: string;
  lastMessagePreview?: string | null;
  unreadCount: number;
  optedOut: boolean;
  adHeadline?: string | null;
  contact?: { id: string; fullName: string } | null;
  lead?: { id: string; fullName: string } | null;
  assignedMembership?: { id: string; userProfile?: { displayName: string } | null } | null;
}

const clean = (value: string | null | undefined) => value?.trim() || null;
const memberOf = (row: ConversationRow["assignedMembership"]) => row ? { id: canonical(row.id), name: clean(row.userProfile?.displayName) ?? "Team member" } : null;
function summary(row: ConversationRow): MobileConversationSummary {
  return {
    id: canonical(row.id),
    channel: row.channel as MobileConversationSummary["channel"],
    title: clean(row.contact?.fullName) ?? clean(row.customerName) ?? row.customerIdentity,
    customerIdentity: row.customerIdentity,
    subject: clean(row.subject),
    status: row.status as MobileConversationSummary["status"],
    priority: row.priority as MobileConversationSummary["priority"],
    lastMessageAt: row.lastMessageAt,
    preview: clean(row.lastMessagePreview),
    unreadCount: row.unreadCount,
    optedOut: row.optedOut,
    assignee: memberOf(row.assignedMembership),
    lead: row.lead ? { id: canonical(row.lead.id), name: row.lead.fullName } : null,
    adHeadline: clean(row.adHeadline),
    needsMatching: !row.contact && !row.lead,
  };
}

export function toMobileInboxList(companyId: string, data: { conversations: ConversationRow[]; nextCursor: string | null; view: string; role: string }): MobileInboxList {
  return {
    companyId: canonical(companyId),
    view: data.view as MobileInboxList["view"],
    role: data.role as MobileInboxList["role"],
    conversations: data.conversations.map(summary),
    nextCursor: data.nextCursor,
  };
}

interface ConversationDetailRow extends Omit<ConversationRow, "lead"> {
  revision: number;
  simulated: boolean;
  channelConnectionId: string | null;
  lead?: { id: string; fullName: string; status: string } | null;
  channelConnection?: { displayName?: string | null } | null;
  serviceWindow: { open: boolean; closesAt: string | null } | null;
  permissions: { me: string; assignOthers: boolean; takeForSelf: boolean; statuses: readonly string[] };
  notes: { id: string; body: string; createdAt: string; author?: { displayName: string } | null }[];
}

interface RepliesRow {
  sendMode: string | null;
  approvalRequired: boolean;
  templateOnly: boolean;
  sendingNote: string;
  mediaAllowed: boolean;
  replies: { stage: string }[];
}

const OPEN_REPLY_STAGES = ["DRAFT", "VALIDATED", "PENDING_APPROVAL", "APPROVED", "QUEUED", "FAILED"];

export function toMobileConversation(companyId: string, conversation: ConversationDetailRow, replies: RepliesRow): MobileConversation {
  return {
    companyId: canonical(companyId),
    conversation: {
      ...summary({ ...conversation, lead: conversation.lead ?? null }),
      revision: conversation.revision,
      contact: conversation.contact ? { id: canonical(conversation.contact.id), name: conversation.contact.fullName } : null,
      lead: conversation.lead ? { id: canonical(conversation.lead.id), name: conversation.lead.fullName, status: conversation.lead.status } : null,
      channelName: clean(conversation.channelConnection?.displayName),
      serviceWindow: conversation.serviceWindow,
    },
    permissions: {
      me: canonical(conversation.permissions.me),
      assignOthers: conversation.permissions.assignOthers,
      takeForSelf: conversation.permissions.takeForSelf,
      statuses: conversation.permissions.statuses as MobileConversation["permissions"]["statuses"],
    },
    composer: {
      sendMode: replies.sendMode,
      approvalRequired: replies.approvalRequired,
      templateOnly: replies.templateOnly,
      // The web offers templates on the same condition (conversation-pane.tsx).
      templates: conversation.channel === "WHATSAPP" && !conversation.simulated && Boolean(conversation.channelConnectionId),
      media: replies.mediaAllowed,
      note: replies.sendingNote,
    },
    openReplies: replies.replies.filter(reply => OPEN_REPLY_STAGES.includes(reply.stage)).length,
    notes: conversation.notes.map(note => ({ id: canonical(note.id), body: note.body, createdAt: note.createdAt, author: clean(note.author?.displayName) })),
  };
}

interface MessageRow {
  id: string;
  direction: string;
  messageType: string;
  content?: string | null;
  contentRedactedAt?: string | null;
  contentHtmlBytes?: number | null;
  deliveryStatus: string;
  createdAt: string;
  author?: { displayName: string } | null;
  attachments: { id: string; fileName: string; mimeType: string; sizeBytes: number; available: boolean; downloading: boolean; mediaError?: string | null }[];
}

export function toMobileMessages(data: { messages: MessageRow[]; earlierCursor: string | null }): MobileMessages {
  return {
    messages: data.messages.map(row => ({
      id: canonical(row.id),
      direction: row.direction === "OUTBOUND" ? "OUTBOUND" : "INBOUND",
      type: row.messageType as MobileMessage["type"],
      text: row.contentRedactedAt ? null : clean(row.content),
      redacted: Boolean(row.contentRedactedAt),
      hasHtml: Boolean(row.contentHtmlBytes),
      deliveryStatus: row.deliveryStatus as MobileMessage["deliveryStatus"],
      createdAt: row.createdAt,
      author: clean(row.author?.displayName),
      attachments: row.attachments.map(({ id: attachmentId, fileName, mimeType, sizeBytes, available, downloading, mediaError }) => ({
        id: canonical(attachmentId), fileName, mimeType, sizeBytes, available, downloading, mediaError: available ? null : clean(mediaError),
      })),
    })),
    earlierCursor: data.earlierCursor,
  };
}

/** GET /api/inbox/assignees: members a conversation can be assigned to (owners, admins and managers choose). */
export const inboxAssigneesSchema = z.array(z.object({ id, name: z.string(), role: z.enum(COMPANY_ROLES) }));
export type InboxAssignee = z.infer<typeof inboxAssigneesSchema>[number];

/** The web's confirmations for assignment changes. */
export function assignmentMessage(toMembershipId: string | null, me: string) {
  if (toMembershipId === null) return "Conversation unassigned.";
  return toMembershipId === me ? "Assigned to you." : "Conversation assigned.";
}

/** The web's limit for an internal note. */
export const MAX_NOTE_LENGTH = 4000;

/** The web's confirmation after linking: whether the sender's number or email is on the customer's record. */
export function linkMessage(result: { identityMatches: boolean }, linked: boolean) {
  if (!linked) return "Unlinked.";
  return result.identityMatches
    ? "Linked; the sender's number or email matches this customer."
    : "Linked. The sender's number or email is not on this customer's record; check it is the same person.";
}

export const linkResultSchema = z.object({ identityMatches: z.boolean() });

/** GET /api/inbox/conversations/[id]/templates: the channel's approved templates, and the others with why they cannot be sent. */
export const conversationTemplatesSchema = z.object({
  templates: z.array(z.object({
    id: text,
    name: z.string(),
    language: z.string(),
    status: z.string(),
    category: z.string(),
    format: z.enum(["POSITIONAL", "NAMED"]),
    header: text,
    body: z.string(),
    footer: text,
    buttons: z.array(z.object({ type: z.string(), text: z.string() })),
    headerMedia: z.enum(["IMAGE", "VIDEO", "DOCUMENT"]).nullable(),
    variables: z.array(z.object({ id: z.string(), part: z.enum(["HEADER", "BODY"]), key: z.string(), example: text })),
    supported: z.boolean(),
    unsupportedReason: text,
  })),
  others: z.array(z.object({ name: z.string(), language: z.string(), status: z.string(), reason: text })),
});
export type ConversationTemplates = z.infer<typeof conversationTemplatesSchema>;

/**
 * Values the member can drop into a template's blanks with one tap, as on the web: the customer's
 * name and first name, the member's name and the company. A phone number is never offered as a name.
 */
export function templateQuickFills(input: { customerName: string | null; memberName: string | null; companyName: string }) {
  const first = (input.customerName ?? "").trim().split(/\s+/)[0] ?? "";
  return [
    { label: "Customer name", value: (input.customerName ?? "").trim() },
    { label: "First name", value: first },
    { label: "Your name", value: (input.memberName ?? "").trim() },
    { label: "Company", value: input.companyName.trim() },
  ].filter(fill => fill.value && !/^\+?\d[\d\s]+$/.test(fill.value));
}
