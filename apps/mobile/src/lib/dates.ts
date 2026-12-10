import { formatDubaiTime } from "@estateos/shared/leads";

/** Dubai has no daylight saving, so a Dubai calendar day is a fixed UTC+4 window. */
const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "short" });
const SHORT_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short" });
const LONG_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", year: "numeric" });

const dubaiDayNumber = (instant: number) => Math.floor((instant + DUBAI_OFFSET_MS) / DAY_MS);

/** Whole Dubai days from `now` to `value`: 0 today, -1 yesterday, 1 tomorrow; null for a broken value. */
export function dubaiDaysFrom(value: string | null | undefined, now: Date = new Date()): number | null {
  const instant = value ? Date.parse(value) : NaN;
  return Number.isFinite(instant) ? dubaiDayNumber(instant) - dubaiDayNumber(now.getTime()) : null;
}

/**
 * A compact time for list rows, in Dubai time: "10:41 AM" today, "Yesterday", "Tue" this week,
 * "8 Dec" this year, "8 Dec 2025" before that.
 */
export function compactTime(value: string | null | undefined, now: Date = new Date()): string {
  const days = dubaiDaysFrom(value, now);
  if (days === null || !value) return "";
  const date = new Date(value);
  if (days === 0) return formatDubaiTime(value);
  if (days === -1) return "Yesterday";
  if (days < 0 && days > -7) return WEEKDAY.format(date);
  const sameYear = new Date(date.getTime() + DUBAI_OFFSET_MS).getUTCFullYear() === new Date(now.getTime() + DUBAI_OFFSET_MS).getUTCFullYear();
  return (sameYear ? SHORT_DAY : LONG_DAY).format(date);
}

export type FollowUpState = "overdue" | "today" | "upcoming";

/** Where a follow-up stands: overdue once its time has passed, "today" until then on its Dubai day. */
export function followUpState(value: string | null | undefined, now: Date = new Date()): FollowUpState | null {
  const instant = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(instant)) return null;
  if (instant < now.getTime()) return "overdue";
  return dubaiDaysFrom(value, now) === 0 ? "today" : "upcoming";
}
