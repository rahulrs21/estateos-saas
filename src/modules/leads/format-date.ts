/** Dates and times shown in the CRM: always Dubai time, with the 12-hour clock ("8 Dec 2026, 10:41 AM"). */

/** "8 Dec 2026" in Dubai. */
const LEAD_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", year: "numeric" });
/** "10:41 AM" in Dubai, with AM/PM in capitals (en-GB would print "am"). */
const LEAD_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dubai", hour: "numeric", minute: "2-digit", hour12: true });

/**
 * A drop-in for `new Intl.DateTimeFormat("en-GB", options)` on the 12-hour clock: "Tue 2:30 PM",
 * "8 Dec 2026, 2:30 PM". Pass the date parts and `minute`; the hour and AM/PM are added here.
 */
export function twelveHour(options: Omit<Intl.DateTimeFormatOptions, "hour" | "hour12" | "hourCycle" | "dateStyle" | "timeStyle">) {
  const formatter = new Intl.DateTimeFormat("en-GB", {...options, hour: "numeric", hour12: true});
  return {format: (date: Date | number) => formatter.format(date).replace(/\s+/g, " ").replace(/\b([ap])\.?m\.?(?=\W|$)/gi, (_, letter: string) => `${letter.toUpperCase()}M`)};
}

/** "8 Dec" in Dubai (no year), for short lists. */
const SHORT_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short" });

const valid = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
};
const clock = (date: Date) => LEAD_TIME.format(date).replace(/\s+/g, " ");

/** "10:41 AM" in Dubai; "" for a missing or broken value. */
export function formatDubaiTime(value: string | null | undefined) {
  const date = valid(value);
  return date ? clock(date) : "";
}

/** "8 Dec, 10:41 AM" in Dubai (no year); "" for a missing or broken value. */
export function formatDubaiShort(value: string | null | undefined) {
  const date = valid(value);
  return date ? `${SHORT_DAY.format(date)}, ${clock(date)}` : "";
}

export function formatLeadDate(value: string | null | undefined, includeTime = false) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  const day = LEAD_DAY.format(date);
  // Some engines put a narrow no-break space before AM/PM; a plain space keeps server and browser text identical.
  return includeTime ? `${day}, ${clock(date)}` : day;
}
