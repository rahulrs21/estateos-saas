import { z } from "zod";

import { canonicalUuid } from "../organizations/server/identifiers";

/**
 * The mobile dashboard (GET /api/mobile/dashboard?range=30d): the web dashboard's own figures
 * (src/modules/dashboard/server/dashboard-data.ts, loadDashboard), with the same role rules: lead
 * figures are company-wide for owners and admins and the member's assigned leads otherwise.
 * Each section loads on its own, so one failure shows in that card only, as on the web.
 */

export const MOBILE_DASHBOARD_RANGES = ["today", "7d", "30d", "90d", "1y"] as const;
export type MobileDashboardRange = (typeof MOBILE_DASHBOARD_RANGES)[number];

const section = <T extends z.ZodType>(data: T) => z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), data }),
  z.object({ status: z.literal("error"), message: z.string() }),
]);

/** A figure's change against the equally long period before ("new" when there was nothing before). */
const changeSchema = z.union([
  z.object({ direction: z.enum(["up", "down", "flat"]), percent: z.number() }),
  z.object({ direction: z.literal("new") }),
]).nullable();

export const mobileDashboardSchema = z.object({
  companyId: z.string().min(1),
  range: z.enum(MOBILE_DASHBOARD_RANGES),
  from: z.string(),
  to: z.string(),
  bucket: z.enum(["day", "week", "month"]),
  /** "Last 30 days", "Today". */
  label: z.string(),
  /** "previous 30 days", "yesterday". */
  versus: z.string(),
  /** Company-wide for owners and admins; the member's assigned leads otherwise. */
  scope: z.enum(["COMPANY", "ASSIGNED_TO_YOU"]),
  leads: section(z.object({
    total: z.number(),
    won: z.number(),
    wonPercent: z.number(),
    overdueFollowUps: z.number(),
    change: z.object({ leads: changeSchema, won: changeSchema }).nullable(),
    /** New leads per bucket, every bucket of the period present (zero when none). */
    volume: z.array(z.object({ date: z.string(), count: z.number() })),
    /** Lead sources by channel, largest first, at most five slices with the rest as "Other". */
    sources: z.object({ total: z.number(), slices: z.array(z.object({ label: z.string(), count: z.number(), percent: z.number() })) }),
    stages: z.array(z.object({ label: z.string(), count: z.number() })),
  })),
  pipeline: section(z.object({ negotiation: z.number(), openLeads: z.number() })),
  tasks: section(z.object({ overdue: z.number(), dueToday: z.number(), dueNext7Days: z.number(), truncated: z.boolean() })),
  activity: section(z.array(z.object({
    id: z.string(),
    title: z.string(),
    tone: z.enum(["lead", "stage", "note", "task", "property", "other"]),
    leadId: z.string(),
    leadName: z.string(),
    actor: z.string(),
    createdAt: z.string(),
  }))),
});
export type MobileDashboard = z.infer<typeof mobileDashboardSchema>;

type Section<T> = { status: "ok"; data: T } | { status: "error"; message: string };
type Change = z.infer<typeof changeSchema>;

/** The parts of the web's loadDashboard result the app shows (checked against it where the route calls this). */
export interface DashboardSource {
  from: string;
  to: string;
  bucket: "day" | "week" | "month";
  leads: Section<{
    summary: { totalLeads: number; wonLeads: number; leadToWonPercent: number; overdueFollowUps: number };
    change: { leads: Change; won: Change } | null;
    volume: { date: string; count: number }[];
    sources: { total: number; slices: { label: string; count: number; percent: number }[] };
    stages: { label: string; count: number }[];
  }>;
  pipeline: Section<{ negotiation: number; openLeads: number }>;
  tasks: Section<{ overdue: number; dueToday: number; dueNext7Days: number; truncated: boolean }>;
  activity: Section<{ id: string; title: string; tone: MobileDashboardTone; leadId: string; leadName: string; actor: string; createdAt: string }[]>;
}
type MobileDashboardTone = "lead" | "stage" | "note" | "task" | "property" | "other";

/** The mobile dashboard from the web's own result; only the parts the app shows. */
export function toMobileDashboard(
  companyId: string,
  range: MobileDashboardRange,
  scope: MobileDashboard["scope"],
  data: DashboardSource,
  period: { label: string; versus: string },
): MobileDashboard {
  return {
    companyId: canonicalUuid(companyId), range, from: data.from, to: data.to, bucket: data.bucket, label: period.label, versus: period.versus, scope,
    leads: data.leads.status === "ok" ? { status: "ok", data: {
      total: data.leads.data.summary.totalLeads,
      won: data.leads.data.summary.wonLeads,
      wonPercent: data.leads.data.summary.leadToWonPercent,
      overdueFollowUps: data.leads.data.summary.overdueFollowUps,
      change: data.leads.data.change,
      volume: data.leads.data.volume.map(point => ({ date: point.date, count: point.count })),
      sources: { total: data.leads.data.sources.total, slices: data.leads.data.sources.slices.map(slice => ({ label: slice.label, count: slice.count, percent: slice.percent })) },
      stages: data.leads.data.stages.map(stage => ({ label: stage.label, count: stage.count })),
    } } : { status: "error", message: data.leads.message },
    pipeline: data.pipeline.status === "ok"
      ? { status: "ok", data: { negotiation: data.pipeline.data.negotiation, openLeads: data.pipeline.data.openLeads } }
      : { status: "error", message: data.pipeline.message },
    tasks: data.tasks.status === "ok"
      ? { status: "ok", data: { overdue: data.tasks.data.overdue, dueToday: data.tasks.data.dueToday, dueNext7Days: data.tasks.data.dueNext7Days, truncated: data.tasks.data.truncated } }
      : { status: "error", message: data.tasks.message },
    activity: data.activity.status === "ok"
      ? { status: "ok", data: data.activity.data.map(row => ({ id: row.id, title: row.title, tone: row.tone, leadId: row.leadId, leadName: row.leadName, actor: row.actor, createdAt: row.createdAt })) }
      : { status: "error", message: data.activity.message },
  };
}

/** The range a request asked for; anything else is the default, 30 days. */
export function mobileDashboardRange(raw: unknown): MobileDashboardRange {
  return MOBILE_DASHBOARD_RANGES.includes(raw as MobileDashboardRange) ? raw as MobileDashboardRange : "30d";
}
