import { z } from "zod";
import { addDays, clockMinutes, DAY, dayKey, dayStart, HOUR, MINUTE, overlaps, viewingMinutes, viewingMinutesSchema, weekday, type WorkingWeek } from "./model";

/*
 * Rules of the booking link (docs/CALENDAR_PLAN.md, "10B") without the database: which times a client is offered and what the
 * link shows. A client only ever asks; the agent confirms. Signing is in booking-link.ts, because this file also runs in the browser.
 */

/** The earliest time offered. */
export const NOTICE_MS = 4 * HOUR;
/** How far ahead times are offered, and how long a new link works. */
export const BOOKING_DAYS = 14;
/** How long an asked or offered time is kept free for one client. */
export const HOLD_MS = 24 * HOUR;
const SLOT_STEP = 30 * MINUTE;

export const REQUEST_STATUSES = ["OPEN", "REQUESTED", "OFFERED", "DECLINED", "CONFIRMED", "CANCELLED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface Span { start: number; end: number }

/** The start times a client may choose: inside working hours, with notice, and while nothing else is on. */
export function freeTimes({ now, week, busy, minutes }: { now: number; week: WorkingWeek; busy: readonly Span[]; minutes: number }): number[] {
  const today = dayKey(now), earliest = now + NOTICE_MS, latest = now + BOOKING_DAYS * DAY, length = minutes * MINUTE, times: number[] = [];
  for (let day = 0; day <= BOOKING_DAYS; day++) {
    const key = addDays(today, day), hours = week[weekday(key)];
    if (!hours) continue;
    const closes = dayStart(key) + clockMinutes(hours.end) * MINUTE;
    for (let start = dayStart(key) + clockMinutes(hours.start) * MINUTE; start + length <= closes; start += SLOT_STEP) {
      if (start < earliest || start > latest) continue;
      if (!busy.some(span => overlaps(span, { start, end: start + length }))) times.push(start);
    }
  }
  return times;
}

/** How long a time is kept for the client, and when the agent and administrators are reminded of an unanswered one: after a day, or two hours before it if that is sooner. */
export const holdFor = (now: number, start: number) => Math.min(now + HOLD_MS, start);
export const remindFor = (now: number, start: number) => Math.max(now, Math.min(now + HOLD_MS, start - 2 * HOUR));

export interface BookingRow {
  status: RequestStatus;
  startsAt?: string | null;
  viewing?: { scheduledAt: string; durationMinutes?: number | null; status: string } | null;
}
export interface BookingState {
  /** The viewing in the calendar, if there is one ahead. It follows changes the agent makes to the viewing itself. */
  booked: Span | null;
  /** DONE: the viewing took place, so the link has nothing left to change. */
  step: "CHOOSE" | "WAITING" | "OFFERED" | "DECLINED" | "CANCELLED" | "BOOKED" | "DONE";
  /** The time asked for or offered. */
  time: number | null;
}
/** What the link stands for now. The viewing decides over the request, because the agent may have moved or cancelled it. */
export function bookingState(row: BookingRow, now: number): BookingState {
  const viewing = row.viewing, start = viewing ? Date.parse(viewing.scheduledAt) : 0, end = start + viewingMinutes(viewing?.durationMinutes) * MINUTE;
  const booked = viewing?.status === "SCHEDULED" && start > now ? { start, end } : null;
  const time = row.startsAt ? Date.parse(row.startsAt) : null, ahead = time !== null && time > now;
  if (row.status === "REQUESTED" && ahead) return { booked, step: "WAITING", time };
  if (row.status === "OFFERED" && ahead) return { booked, step: "OFFERED", time };
  if (row.status === "DECLINED") return { booked, step: "DECLINED", time };
  if (booked) return { booked, step: "BOOKED", time: null };
  if (viewing && viewing.status !== "CANCELLED") return { booked: null, step: "DONE", time: null };
  return { booked: null, step: viewing?.status === "CANCELLED" || row.status === "CANCELLED" ? "CANCELLED" : "CHOOSE", time: null };
}

const words = (value: string) => value.replaceAll("_", " ").toLowerCase();
/** What the client reads about the property. Built from general facts only: never the reference, unit, building, project or address. */
export function publicProperty(property: { propertyType: string; bedrooms?: number | null; community?: string | null; area?: string | null; emirate?: string | null }) {
  const type = words(property.propertyType), rooms = property.bedrooms == null ? "" : property.bedrooms === 0 ? "studio " : `${property.bedrooms}-bedroom `;
  const title = `${rooms}${type}`, emirate = property.emirate ? words(property.emirate).replace(/\b\w/g, letter => letter.toUpperCase()) : "";
  return { title: title[0]!.toUpperCase() + title.slice(1), place: [...new Set([property.community || property.area || "", emirate].filter(Boolean))].join(", ") };
}

/** The exact words a client agrees to, kept with the agreement. */
export const reminderWording = (company: string) => `${company} may send me WhatsApp reminders about my viewings.`;

const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "long", day: "numeric", month: "long" });
const hour = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dubai", hour: "numeric", minute: "2-digit" });
/** "Wednesday 6 January at 3:00 PM", always Dubai time. */
export const spokenTime = (time: number) => `${day.format(time).replace(",", "")} at ${hour.format(time).replace(/\s+/g, " ")}`;
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";
/** Messages for the agent to send. EstateOS never sends them by itself. */
export const inviteMessage = (input: { client: string; property: string; link: string }) =>
  `Hello ${firstName(input.client)}, please choose a time to view the ${input.property}: ${input.link}`;
export const confirmedMessage = (input: { client: string; property: string; time: number; agent: string; link: string | null }) =>
  `Hello ${firstName(input.client)}, your viewing of the ${input.property} is confirmed for ${spokenTime(input.time)} (Dubai time) with ${input.agent}.${input.link ? ` You can change or cancel it here: ${input.link}` : ""}`;

// ---------------------------------------------------------------- input

const timestamp = z.iso.datetime({ offset: true });
const note = z.string().trim().max(500, "Keep the message under 500 characters.").nullish().transform(value => value || null);
export const bookingLinkSchema = z.strictObject({ propertyId: z.uuid(), assignedMembershipId: z.uuid(), durationMinutes: viewingMinutesSchema });
/** The agent's answer. Each carries the version of the request it answers, so a request changed meanwhile is never confirmed. */
export const bookingAnswerSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("confirm"), expectedUpdatedAt: timestamp, acceptClash: z.boolean().default(false) }),
  z.strictObject({ action: z.literal("offer"), expectedUpdatedAt: timestamp, startsAt: timestamp, note }),
  z.strictObject({ action: z.literal("decline"), expectedUpdatedAt: timestamp, note }),
]);
/** What a client can do with the link. */
export const clientActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("request"), startsAt: timestamp, note, reminders: z.boolean().default(false) }),
  z.strictObject({ action: z.literal("accept"), startsAt: timestamp }),
  z.strictObject({ action: z.literal("withdraw") }),
  z.strictObject({ action: z.literal("cancel") }),
]);
