import { z } from "zod";

/*
 * Calendar rules without React, Next.js or the database (docs/CALENDAR_PLAN.md). Every day is a Dubai day: Dubai has no
 * summer time, so a day is always 24 hours from midnight at UTC+4, whatever clock the browser or server uses.
 */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
const DUBAI = 4 * HOUR;

export const CALENDAR_VIEWS = ["day", "week", "month"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export const MAX_PEOPLE = 6;

/** Viewings booked before a length could be chosen, or from the phone app, count as this long. */
export const DEFAULT_VIEWING_MINUTES = 60;
export const MAX_VIEWING_MINUTES = 240;
export const VIEWING_LENGTHS = [15, 30, 45, 60, 90, 120, 150, 180, 240] as const;
export const viewingMinutesSchema = z.number().int().min(15, "A viewing lasts at least 15 minutes.").max(MAX_VIEWING_MINUTES, "A viewing lasts at most 4 hours.");
export const viewingMinutes = (stored: number | null | undefined) => stored ?? DEFAULT_VIEWING_MINUTES;
export const lengthLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours ? `${hours} ${hours === 1 ? "hour" : "hours"}` : "", rest ? `${rest} minutes` : ""].filter(Boolean).join(" ");
};

// ---------------------------------------------------------------- days

/** "2026-12-31": the Dubai day an instant falls on. */
export const dayKey = (time: number) => new Date(time + DUBAI).toISOString().slice(0, 10);
/** The instant a Dubai day starts. */
export const dayStart = (key: string) => Date.parse(`${key}T00:00:00.000Z`) - DUBAI;
export const addDays = (key: string, days: number) => dayKey(dayStart(key) + days * DAY);
/** 0 for Monday to 6 for Sunday: the week starts on Monday, as the UAE's working week does. */
export const weekday = (key: string) => (new Date(`${key}T00:00:00.000Z`).getUTCDay() + 6) % 7;
export const weekStart = (key: string) => addDays(key, -weekday(key));
export function isDayKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
/** Minutes after Dubai midnight, 0 to 1439. */
export const minuteOfDay = (time: number) => Math.floor((time + DUBAI) % DAY / MINUTE);

const monthStart = (key: string) => `${key.slice(0, 7)}-01`;
/** The same day next or last month; the 31st becomes the last day of a shorter month. */
export function addMonths(key: string, months: number) {
  const [year, month, day] = key.split("-").map(Number), first = new Date(Date.UTC(year!, month! - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.toISOString().slice(0, 8)}${String(Math.min(day!, last)).padStart(2, "0")}`;
}

/** The days a view shows. A month is whole weeks, so it also holds the last days of the month before and the first of the next. */
export function viewDays(view: CalendarView, date: string): string[] {
  const span = (from: string, count: number) => Array.from({ length: count }, (_, index) => addDays(from, index));
  if (view === "day") return [date];
  if (view === "week") return span(weekStart(date), 7);
  const from = weekStart(monthStart(date)), nextMonth = monthStart(addMonths(monthStart(date), 1));
  return span(from, Math.ceil((dayStart(nextMonth) - dayStart(from)) / DAY / 7) * 7);
}
export const step = (view: CalendarView, date: string, direction: 1 | -1) =>
  view === "month" ? addMonths(date, direction) : addDays(date, direction * (view === "week" ? 7 : 1));

const label = (options: Intl.DateTimeFormatOptions) => { const format = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }); return (key: string) => format.format(new Date(`${key}T00:00:00.000Z`)); };
export const dayName = label({ weekday: "short" });
export const dayNumber = (key: string) => String(Number(key.slice(8)));
/** "Thursday 31 December" */
export const longDay = (key: string) => label({ weekday: "long", day: "numeric", month: "long" })(key).replace(",", "");
const shortDay = label({ day: "numeric", month: "short" });
const monthName = label({ month: "long", year: "numeric" });
/** The heading of the period on screen: "31 Dec 2026", "28 Dec – 3 Jan 2027" or "December 2026". */
export function periodLabel(view: CalendarView, date: string) {
  if (view === "month") return monthName(date);
  if (view === "day") return `${longDay(date)} ${date.slice(0, 4)}`;
  const days = viewDays("week", date), first = days[0]!, last = days[6]!;
  const from = first.slice(0, 7) === last.slice(0, 7) ? dayNumber(first) : first.slice(0, 4) === last.slice(0, 4) ? shortDay(first) : `${shortDay(first)} ${first.slice(0, 4)}`;
  return `${from} – ${shortDay(last)} ${last.slice(0, 4)}`;
}

// ---------------------------------------------------------------- appointments

export const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;

export type EntryKind = "VIEWING" | "MEETING" | "VIDEO_CALL" | "BLOCK" | "BUSY";
export const ENTRY_LABELS: Record<EntryKind, string> = { VIEWING: "Viewing", MEETING: "Meeting", VIDEO_CALL: "Video call", BLOCK: "Busy time", BUSY: "Busy" };

export interface CalendarEntry {
  /** Unique on the page. A busy time has a number, never the ID of what it hides. */
  id: string;
  kind: EntryKind;
  memberId: string;
  start: number;
  end: number;
  title: string;
  /** Everything below is absent from a busy time. */
  detail?: string;
  href?: string;
  done?: boolean;
  viewing?: { id: string; leadId: string | null; updatedAt: string; minutes: number; confirmation: "PENDING" | "CONFIRMED" | "DECLINED"; movable: boolean; property: string; propertyId: string | null; notes: string | null };
  blockId?: string;
}

/** What someone else sees of an appointment: that the time is taken, and nothing about it. Built from nothing but the person and the times. */
export const asBusy = (entry: Pick<CalendarEntry, "memberId" | "start" | "end">, number: number): CalendarEntry =>
  ({ id: `busy-${number}`, kind: "BUSY", memberId: entry.memberId, start: entry.start, end: entry.end, title: "Busy" });

/** The part of an entry that falls on a day, in minutes after midnight; null when it doesn't touch the day. */
export function onDay(entry: { start: number; end: number }, key: string): { from: number; to: number } | null {
  const start = dayStart(key), from = Math.max(entry.start, start), to = Math.min(entry.end, start + DAY);
  return from < to ? { from: (from - start) / MINUTE, to: (to - start) / MINUTE } : null;
}

/** Side-by-side places for entries that overlap: each gets a lane, and how many lanes its group shares. */
export function lanes<T extends { from: number; to: number }>(items: readonly T[]): Array<T & { lane: number; lanes: number }> {
  const sorted = [...items].sort((a, b) => a.from - b.from || b.to - a.to);
  const result: Array<T & { lane: number; lanes: number }> = [];
  let group: Array<T & { lane: number; lanes: number }> = [], ends: number[] = [], groupEnd = -1;
  const close = () => { for (const item of group) item.lanes = ends.length; result.push(...group); group = []; ends = []; };
  for (const item of sorted) {
    if (item.from >= groupEnd) { close(); groupEnd = -1; }
    const free = ends.findIndex(end => end <= item.from), lane = free === -1 ? ends.length : free;
    ends[lane] = item.to; groupEnd = Math.max(groupEnd, item.to);
    group.push({ ...item, lane, lanes: 1 });
  }
  close();
  return result;
}

/** A place on a day's column as a start time, to the nearest quarter of an hour, so that the appointment still starts that day. */
export const snapToQuarter = (minutes: number) => Math.min(24 * 60 - 15, Math.max(0, Math.round(minutes / 15) * 15));

// ---------------------------------------------------------------- working hours

const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/, "Choose a time for each working day.");
export const clockMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
const workingDay = z.strictObject({ start: clock, end: clock }).refine(day => clockMinutes(day.start) < clockMinutes(day.end), "Working hours must end after they start.").nullable();
/** Monday to Sunday; null is a day off. */
export const workingWeekSchema = z.array(workingDay).length(7);
export type WorkingWeek = z.infer<typeof workingWeekSchema>;
export const DEFAULT_WEEK: WorkingWeek = Array.from({ length: 7 }, (_, day) => day === 6 ? null : { start: "09:00", end: "18:00" });
/** What is stored, or the starting value when nothing usable is. */
export function workingWeek(stored: unknown): WorkingWeek {
  const parsed = workingWeekSchema.safeParse(stored);
  return parsed.success ? parsed.data : DEFAULT_WEEK;
}
/** The parts of a day outside working hours, in minutes after midnight. */
export function closedHours(week: WorkingWeek, key: string): Array<{ from: number; to: number }> {
  const day = week[weekday(key)];
  if (!day) return [{ from: 0, to: 24 * 60 }];
  return [{ from: 0, to: clockMinutes(day.start) }, { from: clockMinutes(day.end), to: 24 * 60 }].filter(part => part.from < part.to);
}

const clockLabel = (minutes: number) => `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${minutes % 1440 < 720 ? "AM" : "PM"}`;
/** Why a viewing doesn't fit the person's week, in the words of the warning; null when it does. It may start as they open and end as they close. */
export function outsideHours(week: WorkingWeek, start: number, minutes: number): string | null {
  const day = week[weekday(dayKey(start))], from = minuteOfDay(start);
  if (!day) return "on the agent's day off";
  const opens = clockMinutes(day.start), closes = clockMinutes(day.end);
  return from >= opens && from + minutes <= closes ? null : `outside the agent's working hours (${clockLabel(opens)} to ${clockLabel(closes)})`;
}
/** What is in the way of a time. The words never say what is booked. */
export const CLASH_WORDS = {
  BOTH: "The agent is busy at this time, and the property already has a viewing then.",
  AGENT: "The agent is busy at this time.",
  PROPERTY: "The property already has a viewing at this time.",
};
/** One warning for everything the person may accept with "Book anyway"; null when nothing is in the way. */
export function timeWarning(agentBusy: boolean, propertyBusy: boolean, outside: string | null) {
  const clash = agentBusy && propertyBusy ? CLASH_WORDS.BOTH : agentBusy ? CLASH_WORDS.AGENT : propertyBusy ? CLASH_WORDS.PROPERTY : null;
  return clash && outside ? `${clash} It is also ${outside}.` : clash ?? (outside ? `This time is ${outside}.` : null);
}

// ---------------------------------------------------------------- input

const timestamp = z.iso.datetime({ offset: true });
const YEAR = 365 * DAY;
export const moveViewingSchema = z.strictObject({
  scheduledAt: timestamp.refine(value => { const time = Date.parse(value), now = Date.now(); return time > now && time <= now + YEAR; }, "Choose a future viewing within one year."),
  durationMinutes: viewingMinutesSchema,
  expectedUpdatedAt: timestamp,
  /** True once the person has seen that something else is booked then. */
  acceptClash: z.boolean().default(false),
});
export const busyBlockSchema = z.strictObject({
  title: z.string().trim().max(160, "Keep the title under 160 characters.").nullable().default(null).transform(value => value || null),
  startsAt: timestamp, endsAt: timestamp,
}).superRefine((value, context) => {
  const start = Date.parse(value.startsAt), end = Date.parse(value.endsAt), now = Date.now();
  const fail = (message: string) => context.addIssue({ code: "custom", message });
  if (end <= start) fail("Busy time must end after it starts.");
  else if (end - start > 31 * DAY) fail("Busy time can last at most 31 days. Add a second one for longer.");
  else if (end <= now) fail("Choose a time that has not passed.");
  else if (start > now + YEAR) fail("Choose a time within one year.");
});
export const workingHoursSchema = z.strictObject({ week: workingWeekSchema });

/** The page's address: the view, a day in it, and whose calendars are shown. Anything unreadable falls back to a sensible value. */
export function readCalendarQuery(query: Record<string, string | string[] | undefined>, today: string) {
  const one = (name: string) => { const value = query[name]; return typeof value === "string" ? value : ""; };
  const view = (CALENDAR_VIEWS as readonly string[]).includes(one("view")) ? one("view") as CalendarView : "week";
  const people = [...new Set(one("people").split(",").filter(id => /^[0-9a-f-]{32,36}$/i.test(id)))].slice(0, MAX_PEOPLE);
  return { view, date: isDayKey(one("date")) ? one("date") : today, people };
}

/** Code of the refusal that asks "Book anyway?", so screens can offer it. */
export const CLASH_CODE = "VIEWING_CLASH";

/** When an agent is reminded of a viewing. */
export const REMINDER_LEAD_MS = HOUR;
