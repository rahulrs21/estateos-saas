import type { MobileDashboardRange } from "@estateos/shared/mobile";

/** The dashboard's periods, as the web's picker names them. */
export const RANGE_LABELS: Record<MobileDashboardRange, { short: string; long: string; days: number }> = {
  today: { short: "Today", long: "Today", days: 1 },
  "7d": { short: "7D", long: "Last 7 days", days: 7 },
  "30d": { short: "30D", long: "Last 30 days", days: 30 },
  "90d": { short: "90D", long: "Last 90 days", days: 90 },
  "1y": { short: "1Y", long: "Last year", days: 365 },
};

export const RANGES = Object.keys(RANGE_LABELS) as MobileDashboardRange[];

/** "1 Nov 2026 – 30 Nov 2026" or "14 Dec 2026" for one day (dates are Dubai calendar days). */
export function rangeText(from: string, to: string) {
  const day = (date: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  return from === to ? day(from) : `${day(from)} – ${day(to)}`;
}

/** "▲ 12% vs previous 30 days", "New this period", or null when there is nothing to compare. */
export function changeText(change: { direction: "up" | "down" | "flat"; percent: number } | { direction: "new" } | null, versus: string) {
  if (!change) return null;
  if (change.direction === "new") return { text: "New this period", tone: "up" as const };
  if (change.direction === "flat") return { text: `No change vs ${versus}`, tone: "neutral" as const };
  return { text: `${change.direction === "up" ? "▲" : "▼"} ${change.percent}% vs ${versus}`, tone: change.direction };
}
