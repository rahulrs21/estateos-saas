import { leadInitials } from "@estateos/shared/leads";
import type { MobileConversationSummary } from "@estateos/shared/mobile";

import type { MobileInboxView } from "@/api/inbox";
import { compactTime } from "@/lib/dates";
import type { ColorToken } from "@/theme/tokens";

/*
 * What the Inbox list shows (05 Inbox in DESIGN_SPEC.md), from GET /api/mobile/inbox. Pure, so
 * tests cover it without rendering.
 */

/** The segmented control. */
export const INBOX_SEGMENTS = [
  { view: "ALL", label: "All" },
  { view: "MINE", label: "Mine" },
  { view: "UNASSIGNED", label: "Unassigned" },
] as const satisfies readonly { view: MobileInboxView; label: string }[];

/** The Filter menu: the web inbox's other views. Choosing one clears the segment. */
export const INBOX_FILTERS = [
  { view: "UNREAD", label: "Unread" },
  { view: "NEEDS_MATCHING", label: "Needs Matching" },
  { view: "OPEN", label: "Open" },
  { view: "PENDING", label: "Pending" },
  { view: "RESOLVED", label: "Resolved" },
] as const satisfies readonly { view: MobileInboxView; label: string }[];

export type InboxFilterView = (typeof INBOX_FILTERS)[number]["view"];

export function inboxFilterFrom(value: unknown): InboxFilterView | null {
  return INBOX_FILTERS.find(filter => filter.view === value)?.view ?? null;
}

/** The list request's view: a Filter choice wins over the segment. */
export function inboxView(segment: number, filter: InboxFilterView | null): MobileInboxView {
  return filter ?? INBOX_SEGMENTS[segment]?.view ?? "ALL";
}

const CHANNELS: Record<MobileConversationSummary["channel"], { label: string; color: ColorToken }> = {
  WHATSAPP: { label: "WhatsApp", color: "successText" },
  EMAIL: { label: "Email", color: "infoText" },
  WEBSITE: { label: "Website", color: "purpleText" },
  INTERNAL: { label: "Internal", color: "secondaryLabel" },
};

export interface InboxRowView {
  id: string;
  title: string;
  /** Null for someone not yet matched to a lead or contact (a person glyph), or a bare number. */
  initials: string | null;
  unread: boolean;
  /** Messages not read yet, for the card's badge. */
  unreadCount: number;
  time: string;
  preview: string;
  /** "WhatsApp" in green, "Email" in blue, "Website" in purple; "Needs matching" in orange. */
  channel: { label: string; color: ColorToken };
  /** After the channel: "Unassigned". */
  detail: string | null;
}

export function inboxRow(conversation: MobileConversationSummary, now: Date): InboxRowView {
  const lettered = /\p{L}/u.test(conversation.title);
  const preview = conversation.channel === "EMAIL"
    ? (conversation.subject ?? conversation.preview)
    : (conversation.preview ?? conversation.subject);
  return {
    id: conversation.id,
    title: conversation.title,
    initials: !conversation.needsMatching && lettered ? leadInitials(conversation.title) || null : null,
    unread: conversation.unreadCount > 0,
    unreadCount: conversation.unreadCount,
    time: compactTime(conversation.lastMessageAt, now),
    preview: preview ?? (conversation.adHeadline ? `From the ad “${conversation.adHeadline}”` : ""),
    channel: conversation.needsMatching ? { label: "Needs matching", color: "warningText" } : CHANNELS[conversation.channel],
    detail: !conversation.needsMatching && !conversation.assignee ? "Unassigned" : null,
  };
}

/** One line for screen readers: who, unread, when, what, and how it came in. */
export function inboxRowLabel(row: InboxRowView) {
  return [row.title, row.unread ? "unread" : null, row.time, row.preview, row.channel.label, row.detail].filter(Boolean).join(", ");
}
