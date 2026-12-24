import type { MobileFigures, MobileLeadReport } from "@estateos/shared/mobile";

import { percentText, shortDay } from "@/features/today/today-model";

/* What Reports and Marketing show, worked out from the server's figures. Pure, so tests cover it without rendering. */

export const countText = (value: number) => value.toLocaleString("en-GB");
export const plural = (count: number, word: string) => `${countText(count)} ${word}${count === 1 ? "" : "s"}`;
export const share = (part: number, whole: number) => (whole > 0 ? `${percentText((part / whole) * 100)}%` : null);

/** "24 Nov 2026 – 24 Dec 2026", the year once when it is the same. */
export function periodText(from: string, to: string) {
  const [fromYear, toYear] = [from.slice(0, 4), to.slice(0, 4)];
  if (from === to) return `${shortDay(to)} ${toYear}`;
  return `${shortDay(from)}${fromYear === toYear ? "" : ` ${fromYear}`} – ${shortDay(to)} ${toYear}`;
}

/** "4m 05s"; a dash when no answered call has a length. */
export function lengthText(seconds: number | null) {
  if (seconds === null) return "–";
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}m ${String(seconds % 60).padStart(2, "0")}s` : `${seconds}s`;
}

/** "5 qualified (42%) · 1 won (8%)", under a channel or campaign. */
export function outcomeLine({ leads, qualified, won }: { leads: number; qualified: number; won: number }) {
  const part = (count: number, word: string) => `${countText(count)} ${word}${count ? ` (${share(count, leads)})` : ""}`;
  return `${part(qualified, "qualified")} · ${part(won, "won")}`;
}

const STEP = { day: "day", week: "week", month: "month" } as const;

/** The chart's three labels: its first and last step, and the best one between them. */
export function volumeLabels({ volume, bucket }: Pick<MobileLeadReport, "volume" | "bucket">): [string, string, string] {
  const best = volume.reduce<{ date: string; count: number } | null>((top, point) => (point.count > (top?.count ?? 0) ? point : top), null);
  const name = (date: string) => (bucket === "month" ? shortDay(date).split(" ")[1] ?? date : shortDay(date));
  const first = volume[0], last = volume.at(-1);
  return [
    first ? name(first.date) : "",
    best ? `Best ${STEP[bucket]}: ${bucket === "week" ? "from " : ""}${name(best.date)}, ${plural(best.count, "lead")}` : "No leads",
    last && last !== first ? name(last.date) : "",
  ];
}

export interface Figure { label: string; value: string; note?: string | null }

/** A campaign's six figures, or those of all campaigns together. */
export const campaignFigureTiles = (figures: MobileFigures): Figure[] => [
  { label: "Spend", value: figures.spend ?? "–", note: figures.spend?.includes(" + ") ? "Several currencies" : null },
  { label: "Leads", value: countText(figures.leads) },
  { label: "Qualified", value: countText(figures.qualified), note: share(figures.qualified, figures.leads) },
  { label: "Won", value: countText(figures.won), note: share(figures.won, figures.leads) },
  { label: "Cost per Lead", value: figures.costPerLead ?? "–" },
  { label: "Cost per Qualified", value: figures.costPerQualified ?? "–" },
];

/** " (42%)" after a count, or nothing when there is nothing to divide by. */
export const percentOf = (part: number, whole: number) => (whole > 0 ? ` (${share(part, whole)})` : "");
