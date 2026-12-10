import { formatDubaiShort } from "@estateos/shared/leads";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Dubai is UTC+4 all year. */
const DUBAI_OFFSET_MS = 4 * HOUR_MS;
/** 10:00 AM in Dubai is 06:00 UTC. */
const MORNING_UTC_MS = 6 * HOUR_MS;
/** "Later today" is offered until 8 PM in Dubai. */
const LATEST_TODAY_HOUR = 20;

export interface FollowUpPreset {
  key: "LATER_TODAY" | "TOMORROW" | "IN_3_DAYS" | "NEXT_WEEK";
  label: string;
  /** The ISO time sent to the server. */
  at: string;
  /** "10 Dec, 10:00 AM", in Dubai time. */
  when: string;
}

const dubaiDay = (instant: number) => Math.floor((instant + DUBAI_OFFSET_MS) / DAY_MS);
/** Dubai day `day` starts at day * DAY_MS - 4 h UTC, so its 10 AM is day * DAY_MS + 6 h. */
const morningOf = (day: number) => day * DAY_MS + MORNING_UTC_MS;

/**
 * Quick follow-up times for the lead form, in Dubai time, so an agent in the field can set the
 * next step with one tap: in two hours (on the hour, until 8 PM), then 10 AM tomorrow, in three
 * days and in a week.
 */
export function followUpPresets(now: Date = new Date()): FollowUpPreset[] {
  const today = dubaiDay(now.getTime());
  const presets: Omit<FollowUpPreset, "when">[] = [];
  const later = Math.ceil(now.getTime() / HOUR_MS) * HOUR_MS + HOUR_MS;
  const laterHour = new Date(later + DUBAI_OFFSET_MS).getUTCHours();
  if (dubaiDay(later) === today && laterHour <= LATEST_TODAY_HOUR) presets.push({ key: "LATER_TODAY", label: "Later today", at: new Date(later).toISOString() });
  presets.push(
    { key: "TOMORROW", label: "Tomorrow", at: new Date(morningOf(today + 1)).toISOString() },
    { key: "IN_3_DAYS", label: "In 3 days", at: new Date(morningOf(today + 3)).toISOString() },
    { key: "NEXT_WEEK", label: "Next week", at: new Date(morningOf(today + 7)).toISOString() },
  );
  return presets.map(preset => ({ ...preset, when: formatDubaiShort(preset.at) }));
}

const SHORT_WEEKDAY = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

export interface FollowUpDay {
  /** Days from today in Dubai: 0 is today. */
  offset: number;
  label: string;
}

/** The next `count` Dubai days for a custom follow-up: "Today", "Tomorrow", then "Fri 12 Dec". */
export function followUpDays(now: Date = new Date(), count = 30): FollowUpDay[] {
  const today = dubaiDay(now.getTime());
  return Array.from({ length: count }, (_, offset) => ({
    offset,
    // A Dubai day number read as a UTC date gives that day's calendar date.
    label: offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : SHORT_WEEKDAY.format(new Date((today + offset) * DAY_MS)).replace(",", ""),
  }));
}

export interface FollowUpTime {
  /** Minutes after midnight, Dubai time. */
  minutes: number;
  label: string;
}

/** Half-hour times from 7:00 AM to 10:00 PM, the hours agents call customers. */
export const FOLLOW_UP_TIMES: FollowUpTime[] = Array.from({ length: 31 }, (_, index) => {
  const minutes = 7 * 60 + index * 30;
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return { minutes, label: `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}` };
});

/** The ISO time of a Dubai day (offset from today) and time of day. */
export function dubaiDateTime(offset: number, minutes: number, now: Date = new Date()): string {
  return new Date((dubaiDay(now.getTime()) + offset) * DAY_MS - DUBAI_OFFSET_MS + minutes * 60_000).toISOString();
}
