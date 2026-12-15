import type { MobileTask } from "@estateos/shared/mobile";
import type { Href } from "expo-router";

/*
 * What Agenda shows (04 Agenda in DESIGN_SPEC.md), from the member's open tasks
 * (GET /api/mobile/tasks). Days are Dubai calendar days. Pure, so tests cover it.
 */

/** Dubai has no daylight saving: a Dubai day is a fixed UTC+4 window. */
const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

const dubaiDayNumber = (instant: number) => Math.floor((instant + DUBAI_OFFSET_MS) / DAY_MS);
/** The UTC date whose calendar fields are the Dubai day's. */
const asCalendar = (dayNumber: number) => new Date(dayNumber * DAY_MS);

const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const LONG_DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export interface AgendaDay {
  /** Dubai day number (days since 1970-01-01 in Dubai). */
  day: number;
  dow: (typeof DOW)[number];
  date: number;
  isToday: boolean;
  /** "Wednesday 16 December", for screen readers. */
  label: string;
}

export const todayNumber = (now: Date) => dubaiDayNumber(now.getTime());
export const dayOf = (iso: string) => dubaiDayNumber(Date.parse(iso));

/** The Monday-to-Sunday week `offset` weeks from this one (0 = this week). */
export function weekDays(now: Date, offset = 0): AgendaDay[] {
  const today = todayNumber(now);
  const weekday = asCalendar(today).getUTCDay(); // 0 Sunday … 6 Saturday
  const monday = today - ((weekday + 6) % 7) + offset * 7;
  return Array.from({ length: 7 }, (_, index) => {
    const day = monday + index;
    const calendar = asCalendar(day);
    return {
      day,
      dow: DOW[calendar.getUTCDay()]!,
      date: calendar.getUTCDate(),
      isToday: day === today,
      label: `${LONG_DOW[calendar.getUTCDay()]} ${calendar.getUTCDate()} ${MONTHS[calendar.getUTCMonth()]}`,
    };
  });
}

/** After a swipe to week `offset`, the same weekday in that week (Wednesday stays Wednesday). */
export function sameWeekdayIn(offset: number, current: number, now: Date) {
  const monday = weekDays(now, 0)[0]!.day;
  const weekday = (((current - monday) % 7) + 7) % 7;
  return monday + offset * 7 + weekday;
}

/** "December" and "2026 · Dubai time" for the selected day. */
export function monthHeading(day: number) {
  const calendar = asCalendar(day);
  return { title: MONTHS[calendar.getUTCMonth()]!, subtitle: `${calendar.getUTCFullYear()} · Dubai time` };
}

/** "Today", else "Wednesday 16". */
export function dayTitle(day: number, now: Date) {
  if (day === todayNumber(now)) return "Today";
  const calendar = asCalendar(day);
  return `${LONG_DOW[calendar.getUTCDay()]} ${calendar.getUTCDate()}`;
}

const TIME = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dubai", hour: "numeric", minute: "2-digit", hour12: true });
const clock = (iso: string) => TIME.format(new Date(iso)).replace(/\s+/g, " ");

/** "Sun 29 Nov, 5:30 PM" in Dubai. */
export function dueDateTime(iso: string) {
  const calendar = asCalendar(dayOf(iso));
  return `${DOW[calendar.getUTCDay()]!.charAt(0)}${DOW[calendar.getUTCDay()]!.slice(1).toLowerCase()} ${calendar.getUTCDate()} ${SHORT_MONTHS[calendar.getUTCMonth()]}, ${clock(iso)}`;
}

export interface AgendaRow {
  key: string;
  task: MobileTask;
  title: string;
  /** "Follow-up with Lukas Brandt", "DEMO-L-007 · Lakeside", "Team queue". */
  subtitle: string;
  /** "Sun 29 Nov, 5:30 PM" when overdue (in red), "5:00 PM" on its day. */
  when: string;
  overdue: boolean;
  href: Href | null;
}

export function agendaRow(task: MobileTask, now: Date): AgendaRow {
  const overdue = Date.parse(task.dueAt) < now.getTime();
  const subtitle = task.kind === "FOLLOW_UP"
    ? (task.leadName ? `Follow-up with ${task.leadName}` : "Follow-up")
    : [task.listing ?? (task.leadName ? task.leadName : null), task.queue ? "Team queue" : null].filter(Boolean).join(" · ") || "Task";
  return {
    key: `${task.kind}:${task.id}`,
    task,
    title: task.title,
    subtitle,
    when: overdue ? dueDateTime(task.dueAt) : clock(task.dueAt),
    overdue,
    href: task.leadId ? { pathname: "/lead/[leadId]", params: { leadId: task.leadId } } : null,
  };
}

/** Overdue (anything past its time, soonest first) and the selected day's tasks still to come. */
export function agendaSections(tasks: readonly MobileTask[], selected: number, now: Date) {
  const rows = tasks.map(task => agendaRow(task, now));
  return {
    overdue: rows.filter(row => row.overdue),
    day: rows.filter(row => !row.overdue && dayOf(row.task.dueAt) === selected),
  };
}

/** "Huda Al Kaabi · done 15 Dec", for tasks completed during this visit. */
export function completedSubtitle(task: MobileTask, doneAt: Date) {
  const calendar = asCalendar(todayNumber(doneAt));
  return [task.leadName ?? task.listing, `done ${calendar.getUTCDate()} ${SHORT_MONTHS[calendar.getUTCMonth()]}`].filter(Boolean).join(" · ");
}
