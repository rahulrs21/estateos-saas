import type { MobileDashboard, MobileDashboardRange, MobileTask, QuietLead } from "@estateos/shared/mobile";
import type { Href } from "expo-router";

import type { SymbolName } from "@/components/ui/glyph";
import { dueLabel, relativeDue } from "@/lib/dates";
import type { TileColor } from "@/theme/tokens";

/*
 * What Today shows, worked out from the server's figures (GET /api/mobile/dashboard?range=30d and
 * GET /api/mobile/tasks). Pure, so tests cover it without rendering.
 */

const EYEBROW = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "long", day: "numeric", month: "long" });

/** "TUESDAY, 15 DECEMBER", the Dubai date. */
export function todayEyebrow(now: Date = new Date()) {
  const parts = Object.fromEntries(EYEBROW.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.weekday}, ${parts.day} ${parts.month}`.toUpperCase();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "16 Nov" from a calendar date ("2026-11-16"). */
export function shortDay(date: string) {
  const [, month, day] = date.split("-").map(Number);
  return month && day ? `${day} ${MONTHS[month - 1] ?? ""}`.trim() : date;
}

/** One decimal, without a trailing ".0": 2.98 → "3", 4.48 → "4.5". */
export function percentText(value: number) {
  if (!Number.isFinite(value)) return "0";
  return value.toFixed(1).replace(/\.0$/, "");
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

type Bucket = MobileDashboard["bucket"];

/** What one bar of the chart stands for: "16 Nov", "Week of 16 Nov", "Nov 2026". */
export function bucketLabel(date: string, bucket: Bucket) {
  if (bucket === "month") {
    const [year, month] = date.split("-").map(Number);
    return month ? `${MONTHS[month - 1] ?? ""} ${year}` : date;
  }
  return bucket === "week" ? `Week of ${shortDay(date)}` : shortDay(date);
}

export interface NewLeadsWidget {
  total: number;
  perDay: string;
  daily: number[];
  labels: [string, string, string];
}

/**
 * The New Leads figures: the count, the daily average and the chart with its three labels. Longer
 * periods come by week or month; `days` is then the period's real length.
 */
export function newLeadsWidget(leads: { total: number; volume: readonly { date: string; count: number }[] }, bucket: Bucket = "day", days = Math.max(1, leads.volume.length)): NewLeadsWidget {
  const { volume } = leads;
  const first = volume[0];
  const last = volume[volume.length - 1];
  const best = volume.reduce<{ date: string; count: number } | null>((top, point) => (point.count > (top?.count ?? 0) ? point : top), null);
  return {
    total: leads.total,
    perDay: `${percentText(leads.total / days)} per day`,
    daily: volume.map(point => point.count),
    labels: [
      first ? (bucket === "month" ? bucketLabel(first.date, bucket) : shortDay(first.date)) : "",
      best ? `Best ${bucket}: ${bucket === "month" ? bucketLabel(best.date, bucket) : shortDay(best.date)}, ${plural(best.count, "lead")}` : "No leads yet",
      last ? (bucket === "month" ? bucketLabel(last.date, bucket) : shortDay(last.date)) : "",
    ],
  };
}

/** How many days a period has, both ends counted. */
export function periodDays(from: string, to: string) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return Number.isFinite(days) && days > 0 ? days : 1;
}

export interface ChangeLine { text: string; direction: "up" | "down" | "flat" }

/** Against the equally long period before: "12% vs previous 30 days". Null when there is nothing to compare. */
export function changeLine(change: LeadChange | undefined, versus: string): ChangeLine | null {
  if (!change) return null;
  if (change.direction === "new") return { text: `New vs ${versus}`, direction: "up" };
  if (change.direction === "flat") return { text: `No change vs ${versus}`, direction: "flat" };
  return { text: `${percentText(Math.abs(change.percent))}% vs ${versus}`, direction: change.direction };
}
type LeadFigures = Extract<MobileDashboard["leads"], { status: "ok" }>["data"];
type LeadChange = NonNullable<LeadFigures["change"]>["leads"];

/** What is due: today's count, and how many wait from before. */
export function dueFigures(tasks: { overdue: number; dueToday: number; dueNext7Days: number; truncated: boolean }) {
  const more = tasks.truncated ? "+" : "";
  return {
    value: `${tasks.dueToday}${more}`,
    caption: tasks.overdue ? `${tasks.overdue}${more} overdue` : tasks.dueNext7Days ? `${tasks.dueNext7Days}${more} in 7 days` : "nothing waiting",
    overdue: tasks.overdue > 0,
  };
}

/** The stages that hold leads, in the pipeline's own order, each with its share of the fullest one (0 to 1). */
export function stageRows(stages: readonly { label: string; count: number }[]) {
  const held = stages.filter(stage => stage.count > 0);
  const most = Math.max(1, ...held.map(stage => stage.count));
  return held.map(stage => ({ ...stage, share: stage.count / most }));
}

/** "3% win rate" and "4.5% of leads", from the same period's figures. */
export function outcomeCaptions(leads: { total: number; wonPercent: number }, negotiation: number) {
  return {
    won: `${percentText(leads.wonPercent)}% win rate`,
    negotiating: `${percentText(leads.total > 0 ? (negotiation / leads.total) * 100 : 0)}% of leads`,
  };
}

export interface UpNextRow {
  key: string;
  title: string;
  subtitle: string;
  overdue: boolean;
  tile: TileColor;
  symbol: SymbolName;
  href: Href;
}

/**
 * Up Next: the member's soonest tasks, overdue first (the list arrives soonest first). The team
 * queue (unassigned work tasks) stays in Agenda. A task about a lead opens the lead; others, Agenda.
 */
export function upNextRows(tasks: readonly MobileTask[], now: Date = new Date(), limit = 3): UpNextRow[] {
  return tasks.filter(task => !task.queue).slice(0, limit).map(task => {
    const overdue = Date.parse(task.dueAt) < now.getTime();
    const about = task.leadName ?? task.listing;
    return {
      key: `${task.kind}:${task.id}`,
      title: task.title,
      subtitle: [about, overdue ? relativeDue(task.dueAt, now) : dueLabel(task.dueAt, now)].filter(Boolean).join(" · "),
      overdue,
      tile: overdue ? "red" : task.kind === "FOLLOW_UP" ? "purple" : "blue",
      symbol: overdue ? "clock" : task.kind === "FOLLOW_UP" ? "calendar" : "checkmark",
      href: task.leadId ? { pathname: "/lead/[leadId]", params: { leadId: task.leadId } } : "/agenda",
    };
  });
}

/** "Qualified · quiet for 23 days · Rahul DXB". */
export const quietLine = (lead: QuietLead) => [lead.stage, `quiet for ${lead.quietDays} days`, lead.assignee].filter(Boolean).join(" · ");

/** The lead figures, or why they are missing. */
export function leadFigures(dashboard: MobileDashboard | undefined) {
  if (!dashboard) return null;
  return dashboard.leads.status === "ok" ? dashboard.leads.data : null;
}

/** The periods at the top of Today (the web dashboard's own ranges): on the button, and in full for screen readers. */
export const RANGE_CHOICES: { range: MobileDashboardRange; short: string; label: string }[] = [
  { range: "today", short: "Today", label: "Today" },
  { range: "7d", short: "7D", label: "Last 7 days" },
  { range: "30d", short: "30D", label: "Last 30 days" },
  { range: "90d", short: "90D", label: "Last 90 days" },
  { range: "1y", short: "1Y", label: "Last 12 months" },
];
