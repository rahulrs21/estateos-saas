export type DemoChannelTone = "success" | "info" | "purple" | "warning";

export type DemoConversationRow = {
  id: string;
  /** Null for an unknown sender: a person glyph instead of initials. */
  initials: string | null;
  name: string;
  time: string;
  preview: string;
  channel: { label: string; tone: DemoChannelTone };
  /** After the channel: " · Unassigned". */
  detail: string | null;
  unread: boolean;
};

export const demoInboxSegments = ["All", "Mine", "Unassigned"] as const;

export const demoConversations: DemoConversationRow[] = [
  { id: "huda", initials: "HA", name: "Huda Al Kaabi", time: "10:12", preview: "Saturday works. Is the 3-bed still available?", channel: { label: "WhatsApp", tone: "success" }, detail: null, unread: true },
  { id: "rahul", initials: "R", name: "Rahul", time: "9 Dec", preview: "Hi", channel: { label: "WhatsApp", tone: "success" }, detail: "Unassigned", unread: true },
  { id: "fazahome", initials: "SF", name: "Support Fazahome", time: "26 Nov", preview: "Website enquiry: Testing", channel: { label: "Website", tone: "purple" }, detail: "Unassigned", unread: false },
  { id: "emma", initials: "EJ", name: "Emma Johansson", time: "25 Nov", preview: "Re: Viewing confirmation", channel: { label: "Email", tone: "info" }, detail: "Viewing scheduled", unread: false },
  { id: "unknown", initials: null, name: "Unknown sender", time: "23 Nov", preview: "Not linked to a lead or contact yet", channel: { label: "Needs matching", tone: "warning" }, detail: null, unread: false },
];

export type DemoChatItem =
  | { kind: "text"; id: string; direction: "in" | "out"; text: string }
  | { kind: "property"; id: string; direction: "out"; price: string; title: string };

export const demoChat = {
  unread: 1,
  initials: "HA",
  name: "Huda Al Kaabi",
  systemLine: { channel: "WhatsApp", time: " · Today 09:58", window: "Reply window open for 21 more hours" },
  items: [
    { kind: "text", id: "m1", direction: "in", text: "We loved the townhouse at Yas Gardens. Can my husband see it this weekend?" },
    { kind: "text", id: "m2", direction: "out", text: "Of course! Saturday 11 AM or Sunday 4 PM?" },
    { kind: "property", id: "m3", direction: "out", price: "AED 2,810,000", title: "Marisol Yas Gardens · 3 bd · 2,350 sq ft" },
    { kind: "text", id: "m4", direction: "in", text: "Saturday works. Is the 3-bed still available?" },
  ] satisfies DemoChatItem[],
  /** Sent when the first suggestion is tapped. */
  sentReply: "Yes, it's available. See you Saturday at 11 AM!",
  delivered: "Delivered",
  suggestions: ["Yes, see you Sat 11 AM", "Book viewing"],
  composerPlaceholder: "WhatsApp",
} as const;
