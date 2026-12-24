import { formatDubaiTime } from "@estateos/shared/leads";
import { MEETING_STATUS_LABELS, needsLink, type MeetingProvider } from "@estateos/shared/meetings";
import type { MobileMeeting } from "@estateos/shared/mobile";

import type { SymbolName } from "@/components/ui/glyph";
import { dayHeading, dubaiDaysFrom } from "@/lib/dates";
import { dubaiDateTime, FOLLOW_UP_TIMES, followUpDays, type FollowUpDay, type FollowUpTime } from "@/lib/follow-up-presets";

export const providerSymbol = (provider: MeetingProvider): SymbolName => (needsLink(provider) ? "video" : provider === "PHONE" ? "phone" : "pin");

/** "Today, 3:00 PM – 3:30 PM", in Dubai time. */
export const meetingTime = (startsAt: string, endsAt: string, now: Date) => `${dayHeading(startsAt, now)}, ${formatDubaiTime(startsAt)} – ${formatDubaiTime(endsAt)}`;

/** How it ended, or that nobody has said yet; nothing for a meeting still to come. */
export function meetingState(meeting: Pick<MobileMeeting, "status" | "endsAt">, now: Date): string | null {
  if (meeting.status !== "SCHEDULED") return MEETING_STATUS_LABELS[meeting.status];
  return Date.parse(meeting.endsAt) <= now.getTime() ? "No outcome yet" : null;
}

export const minutesLabel = (minutes: number) => (minutes < 60 || minutes % 30 ? `${minutes} min` : `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`);

const MINUTE = 60_000;
const minutesOfDay = (at: string) => { const date = new Date(Date.parse(at) + 240 * MINUTE); return date.getUTCHours() * 60 + date.getUTCMinutes(); };

/** Tomorrow at 10 AM in Dubai. */
export const defaultStart = (now: Date) => dubaiDateTime(1, 600, now);

/**
 * The days and times to choose from, always with the chosen ones among them: a meeting set on the
 * web can start at 10:10 PM two months from now, and opening the form must not move it.
 */
export function startChoices(startsAt: string, now: Date): { day: number; minutes: number; days: FollowUpDay[]; times: FollowUpTime[] } {
  const day = dubaiDaysFrom(startsAt, now) ?? 1;
  const minutes = minutesOfDay(startsAt);
  const days = followUpDays(now);
  const times = FOLLOW_UP_TIMES;
  return {
    day,
    minutes,
    days: days.some(option => option.offset === day) ? days : [...days, { offset: day, label: dayHeading(startsAt, now) }].sort((a, b) => a.offset - b.offset),
    times: times.some(option => option.minutes === minutes) ? times : [...times, { minutes, label: formatDubaiTime(startsAt) }].sort((a, b) => a.minutes - b.minutes),
  };
}

export const passed = (day: number, minutes: number, now: Date) => Date.parse(dubaiDateTime(day, minutes, now)) <= now.getTime();
