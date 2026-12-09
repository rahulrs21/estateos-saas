const DUBAI_HOUR = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", hour: "numeric", hourCycle: "h23" });
const DUBAI_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "long", day: "numeric", month: "long" });

/** "Good morning" by the Dubai clock, like every other time in EstateOS. */
export function greeting(now: Date = new Date()): string {
  const hour = Number(DUBAI_HOUR.format(now));
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "Wednesday 9 December" in Dubai. */
export function dubaiDayLabel(now: Date = new Date()): string {
  return DUBAI_DAY.format(now).replace(",", "");
}

/** The first name to greet someone by, or null to greet without a name. */
export function firstName(displayName: string | null | undefined): string | null {
  const first = displayName?.trim().split(/\s+/)[0];
  return first && !first.includes("@") ? first : null;
}
