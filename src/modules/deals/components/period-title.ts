import type { VolumeBucket } from "@/modules/dashboard/dashboard-model";

const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AE", { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

/** "14 Dec 2026", "Week of 14 Dec 2026" or "December 2026", for the chart and the table that repeats it. */
export function bucketTitle(date: string, bucket: VolumeBucket) {
  if (bucket === "month") return format(date, { month: "long", year: "numeric" });
  const day = format(date, { day: "numeric", month: "short", year: "numeric" });
  return bucket === "week" ? `Week of ${day}` : day;
}
