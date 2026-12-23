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

export interface NewLeadsWidget {
  total: number;
  perDay: string;
  daily: number[];
  labels: [string, string, string];
}

/** The New Leads widget: the count, the daily average and the chart with its three labels. */
export function newLeadsWidget(leads: { total: number; volume: readonly { date: string; count: number }[] }): NewLeadsWidget {
  const { volume } = leads;
  const days = Math.max(1, volume.length);
  const first = volume[0];
  const last = volume[volume.length - 1];
  const best = volume.reduce<{ date: string; count: number } | null>((top, point) => (point.count > (top?.count ?? 0) ? point : top), null);
  return {
    total: leads.total,
    perDay: `${percentText(leads.total / days)} per day`,
    daily: volume.map(point => point.count),
    labels: [
      first ? shortDay(first.date) : "",
      best ? `Best day: ${shortDay(best.date)}, ${plural(best.count, "lead")}` : "No leads yet",
      last ? shortDay(last.date) : "",
    ],
  };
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

/** The periods the Pipeline overview chip offers (the web dashboard's own ranges). */
export const RANGE_CHOICES: { range: MobileDashboardRange; label: string }[] = [
  { range: "today", label: "Today" },
  { range: "7d", label: "Last 7 days" },
  { range: "30d", label: "Last 30 days" },
  { range: "90d", label: "Last 90 days" },
  { range: "1y", label: "Last 12 months" },
];
