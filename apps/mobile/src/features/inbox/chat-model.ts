import { CHANNEL_LABELS, DELIVERY_LABELS } from "@estateos/shared/inbox";
import { formatDubaiTime, leadInitials } from "@estateos/shared/leads";
import type { MobileConversation, MobileMessage } from "@estateos/shared/mobile";

import { dubaiDaysFrom } from "@/lib/dates";

/*
 * What Chat shows (06 Chat in DESIGN_SPEC.md), from GET /api/mobile/inbox/[id] and its
 * /messages. Pure, so tests cover it without rendering.
 */

const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "long", day: "numeric", month: "long" });
const dayKey = (value: string) => new Date(Date.parse(value) + 4 * 3_600_000).toISOString().slice(0, 10);

/** "Today", "Yesterday", "Tuesday 8 December". */
export function dayLabel(value: string, now: Date) {
  const days = dubaiDaysFrom(value, now);
  if (days === 0) return "Today";
  if (days === -1) return "Yesterday";
  return DAY.format(new Date(value)).replace(",", "");
}

export type ThreadRow =
  | { kind: "message"; key: string; message: MobileMessage; status: string | null }
  | { kind: "day"; key: string; label: string };

/**
 * Newest first, for an inverted list, with the day above each Dubai day's messages. Like
 * Messages, only the newest message the team sent says "Delivered" or "Read"; a failed one always
 * says so.
 */
export function threadRows(pages: readonly { messages: readonly MobileMessage[] }[], now: Date): ThreadRow[] {
  const ordered = pages.flatMap(page => page.messages.slice().reverse());
  const newestOutbound = ordered.find(message => message.direction === "OUTBOUND" && message.type !== "SYSTEM")?.id;
  const rows: ThreadRow[] = [];
  ordered.forEach((message, index) => {
    const failed = message.direction === "OUTBOUND" && message.deliveryStatus === "FAILED";
    rows.push({
      kind: "message",
      key: message.id,
      message,
      status: failed ? "Not Delivered" : message.id === newestOutbound ? DELIVERY_LABELS[message.deliveryStatus] : null,
    });
    const older = ordered[index + 1];
    if (!older || dayKey(older.createdAt) !== dayKey(message.createdAt)) rows.push({ kind: "day", key: `day-${dayKey(message.createdAt)}`, label: dayLabel(message.createdAt, now) });
  });
  return rows;
}

const HOUR = 3_600_000;

/**
 * The line at the top of the thread: "WhatsApp · Today 9:58 AM" (when the customer last wrote),
 * then the WhatsApp reply window: "Reply window open for 21 more hours".
 */
export function systemLine(conversation: MobileConversation["conversation"], now: Date) {
  const window = conversation.serviceWindow;
  const closesAt = window?.closesAt ? Date.parse(window.closesAt) : NaN;
  // WhatsApp's window closes 24 hours after the customer's last message.
  const lastInbound = Number.isFinite(closesAt) ? new Date(closesAt - 24 * HOUR).toISOString() : conversation.lastMessageAt;
  const when = `${dayLabel(lastInbound, now)} ${formatDubaiTime(lastInbound)}`;
  let windowText: string | null = null;
  if (window) {
    if (!window.open || !Number.isFinite(closesAt) || closesAt <= now.getTime()) windowText = "Reply window closed";
    else {
      const hours = Math.floor((closesAt - now.getTime()) / HOUR);
      windowText = hours < 1 ? "Reply window open for less than an hour" : `Reply window open for ${hours} more ${hours === 1 ? "hour" : "hours"}`;
    }
  }
  return { channel: CHANNEL_LABELS[conversation.channel], when, window: windowText };
}

/** Initials for the header avatar; a person glyph for a number or address. */
export function chatInitials(title: string) {
  return /\p{L}/u.test(title) ? leadInitials(title) || null : null;
}

/** What to show for a message with no text, by its type. */
const TYPE_LABELS: Partial<Record<MobileMessage["type"], string>> = {
  IMAGE: "Photo", VIDEO: "Video", AUDIO: "Voice message", DOCUMENT: "Document", LOCATION: "Location", CONTACTS: "Contact card", TEMPLATE: "Template message", UNKNOWN: "Message",
};

export function messageBody(message: MobileMessage) {
  if (message.redacted) return "Removed under the company's message retention rules.";
  return message.text ?? (message.attachments.length ? null : TYPE_LABELS[message.type] ?? "Message");
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
