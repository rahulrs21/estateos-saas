import { z } from "zod";

import {
  CAMPAIGN_PLATFORMS, CAMPAIGN_STATUSES, CAMPAIGN_STATUS_LABELS, PLATFORM_SHORT_LABELS, costs, formatMoney,
  type CampaignFigures, type CampaignPlatform, type CampaignRow, type CampaignStatus,
} from "../campaigns/model";
import { CALL_OUTCOMES } from "../communications/model";
import { bucketForDays, calendarDate, fillVolumeSeries, inclusiveDays, shiftDate } from "../dashboard/dashboard-model";
import { LEAD_CHANNEL_LABELS, type LeadChannel } from "../lead-capture/attribution";
import { costPerLeadLabel, spendLabel, type SourceReport } from "../lead-capture/source-report";

/**
 * Reports and campaigns on the phone, view only (Phase 5). The figures are the web's own: the lead
 * report (GET /api/mobile/reports/leads, from getLeadAnalytics), the calls and meetings report (the
 * web's GET /api/communications/reports) and campaigns (GET /api/mobile/campaigns). The server
 * decides whose figures a member sees; money arrives as text, already in its own currency.
 */

// --- Periods (Dubai calendar days, both ends included) -------------------------------------------

export const REPORT_PERIODS = ["7d", "30d", "90d", "thisMonth", "lastMonth", "1y"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];
/** Calls and meetings: the server covers at most 92 days. */
export const CALL_REPORT_PERIODS = REPORT_PERIODS.filter(period => period !== "1y");
export const REPORT_PERIOD_LABELS: Record<ReportPeriod, string> = {
  "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days", thisMonth: "This month", lastMonth: "Last month", "1y": "Last 12 months",
};

export function reportDates(period: ReportPeriod, now: Date): { from: string; to: string } {
  const today = calendarDate(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  if (period === "thisMonth") return { from: monthStart, to: today };
  if (period === "lastMonth") {
    const to = shiftDate(monthStart, -1);
    return { from: `${to.slice(0, 7)}-01`, to };
  }
  return { from: shiftDate(today, 1 - { "7d": 7, "30d": 30, "90d": 90, "1y": 365 }[period]), to: today };
}

export const isReportPeriod = (value: unknown): value is ReportPeriod => REPORT_PERIODS.includes(value as ReportPeriod);

// --- Leads ---------------------------------------------------------------------------------------

const text = z.string().nullable();
const counted = z.array(z.object({ label: z.string(), count: z.number() }));
const choices = z.array(z.object({ id: z.string().min(1), label: z.string() }));
const sourceFigures = { leads: z.number(), qualified: z.number(), won: z.number() };

export const mobileLeadReportSchema = z.object({
  companyId: z.string().min(1),
  from: z.string(),
  to: z.string(),
  bucket: z.enum(["day", "week", "month"]),
  /** Company-wide for owners and administrators; the member's assigned leads otherwise. */
  scope: z.enum(["COMPANY", "ASSIGNED_TO_YOU"]),
  summary: z.object({ total: z.number(), won: z.number(), wonPercent: z.number(), unassigned: z.number(), overdueFollowUps: z.number() }),
  /** Every day, week or month of the period, zero where no lead was created. */
  volume: z.array(z.object({ date: z.string(), count: z.number() })),
  channels: z.array(z.object({ key: z.string(), label: z.string(), ...sourceFigures })),
  /** Spend and cost per lead only where the server shows them: owners and administrators, without filters. */
  campaigns: z.array(z.object({ key: z.string(), label: z.string(), channel: text, spend: text, costPerLead: text, ...sourceFigures })),
  sources: counted,
  stages: counted,
  agents: counted,
  options: z.object({ sources: choices, stages: choices, agents: choices }),
});
export type MobileLeadReport = z.infer<typeof mobileLeadReportSchema>;

export interface LeadReportFilters { period: ReportPeriod; agent: string | null; source: string | null; stage: string | null }
export const NO_LEAD_REPORT_FILTERS: LeadReportFilters = { period: "30d", agent: null, source: null, stage: null };
export const leadReportQuery = (filters: LeadReportFilters, now: Date) => ({
  ...reportDates(filters.period, now), assignedMembershipId: filters.agent, sourceId: filters.source, pipelineStageId: filters.stage,
});

/** The parts of the web's getLeadAnalytics result the app shows (checked against it where the route calls this). */
export interface LeadReportSource {
  filters: { from: string; to: string };
  scope: MobileLeadReport["scope"];
  organizationId: string;
  summary: { totalLeads: number; unassignedLeads: number; wonLeads: number; overdueFollowUps: number; leadToWonPercent: number };
  sources: { label: string; count: number }[]; stages: { label: string; count: number }[]; byAgent: { label: string; count: number }[];
  volume: { label: string; count: number; bucket?: string }[];
  origins: SourceReport;
  options: { sources: { id: string; label: string }[]; stages: { id: string; label: string }[]; agents: { id: string; label: string }[] };
}

export const leadReportBucket = (from: string, to: string) => bucketForDays(inclusiveDays(from, to));

export function toMobileLeadReport(data: LeadReportSource): MobileLeadReport {
  const { from, to } = data.filters;
  const bucket = leadReportBucket(from, to);
  const rows = (list: { label: string; count: number }[]) => list.map(row => ({ label: row.label, count: row.count }));
  const options = (list: { id: string; label: string }[]) => list.map(item => ({ id: item.id, label: item.label }));
  return {
    companyId: data.organizationId, from, to, bucket, scope: data.scope,
    summary: {
      total: data.summary.totalLeads, won: data.summary.wonLeads, wonPercent: data.summary.leadToWonPercent,
      unassigned: data.summary.unassignedLeads, overdueFollowUps: data.summary.overdueFollowUps,
    },
    volume: fillVolumeSeries(data.volume, from, to, bucket),
    channels: data.origins.channels.map(row => ({ key: row.channel, label: row.label, leads: row.leads, qualified: row.qualified, won: row.won })),
    campaigns: data.origins.campaigns.map(row => ({
      key: row.key, label: row.label, channel: row.channelLabel || null, leads: row.leads, qualified: row.qualified, won: row.won,
      spend: (data.origins.spendShown && spendLabel(row.spend)) || null, costPerLead: (data.origins.spendShown && costPerLeadLabel(row)) || null,
    })),
    sources: rows(data.sources), stages: rows(data.stages), agents: rows(data.byAgent),
    options: { sources: options(data.options.sources), stages: options(data.options.stages), agents: options(data.options.agents) },
  };
}

// --- Calls and meetings (the web's own endpoint) ---------------------------------------------------

const callTotals = {
  attempts: z.number(), answered: z.number(), incoming: z.number(), missed: z.number(), conversations: z.number(), averageAnsweredSeconds: z.number().nullable(),
};
const meetingTotals = z.object({ scheduled: z.number(), held: z.number(), noShow: z.number(), cancelled: z.number() });

export const mobileCallReportSchema = z.object({
  from: z.string(),
  to: z.string(),
  companyWide: z.boolean(),
  /** More calls than one report covers: the figures are of the latest ones. */
  truncated: z.boolean(),
  manualCalls: z.number(),
  totals: z.object({ ...callTotals, inProgress: z.number() }),
  outcomes: z.array(z.object({ outcome: z.enum(CALL_OUTCOMES), count: z.number() })),
  meetings: meetingTotals,
  byAgent: z.array(z.object({
    agentId: z.string().min(1), agentName: z.string(), ...callTotals, answerRate: z.number().nullable(), interested: z.number(), viewingRequested: z.number(), meetings: meetingTotals,
  })),
  agents: z.array(z.object({ id: z.string().min(1), name: z.string() })),
});
export type MobileCallReport = z.infer<typeof mobileCallReportSchema>;

export interface CallReportFilters { period: ReportPeriod; agent: string | null }
export const callReportQuery = (filters: CallReportFilters, now: Date) => ({
  ...reportDates(filters.period === "1y" ? "90d" : filters.period, now), agent: filters.agent,
});

// --- Campaigns -------------------------------------------------------------------------------------

/** Owners, administrators and managers see campaigns and spend; the server checks it again. */
export const seesCampaigns = (role: string) => role === "OWNER" || role === "ADMIN" || role === "MANAGER";

/** Spend and costs as text ("AED 5,000", "AED 5,000 + USD 100"); null without any, and no cost across currencies. */
const figures = { leads: z.number(), qualified: z.number(), won: z.number(), spend: text, costPerLead: text, costPerQualified: text, costPerWon: text };
const campaignRow = z.object({ key: z.string().min(1), name: z.string(), platform: text, channel: text, status: text, ...figures });

export const mobileCampaignListSchema = z.object({
  companyId: z.string().min(1), from: z.string(), to: z.string(),
  totals: z.object(figures),
  campaigns: z.array(campaignRow),
});
export type MobileCampaignList = z.infer<typeof mobileCampaignListSchema>;
export type MobileCampaignRow = MobileCampaignList["campaigns"][number];
export type MobileFigures = MobileCampaignList["totals"];

export const mobileCampaignSchema = z.object({
  companyId: z.string().min(1), from: z.string(), to: z.string(),
  campaign: campaignRow,
  /** Its record; null for a campaign only found in leads. */
  details: z.object({ startsOn: text, endsOn: text, budget: text, owner: text, notes: text }).nullable(),
  entries: z.array(z.object({ id: z.string().min(1), from: z.string(), to: z.string(), amount: z.string(), source: z.string(), note: text })),
  /** All time, not only the chosen days. */
  channels: counted,
});
export type MobileCampaign = z.infer<typeof mobileCampaignSchema>;

export interface CampaignFilters { period: ReportPeriod; status: CampaignStatus | null; platform: CampaignPlatform | null }
export const NO_CAMPAIGN_FILTERS: CampaignFilters = { period: "30d", status: null, platform: null };
export const campaignQuery = (filters: CampaignFilters, now: Date) => ({ ...reportDates(filters.period, now), status: filters.status, platform: filters.platform });
export const CAMPAIGN_STATUS_CHOICES = CAMPAIGN_STATUSES.map(value => ({ value, label: CAMPAIGN_STATUS_LABELS[value] }));
export const CAMPAIGN_PLATFORM_CHOICES = CAMPAIGN_PLATFORMS.map(value => ({ value, label: PLATFORM_SHORT_LABELS[value] }));

const channelLabel = (channel: string | null) => (channel ? LEAD_CHANNEL_LABELS[channel as LeadChannel] ?? channel : null);
const platformLabel = (platform: string | null) => (!platform || platform === "direct" ? null : PLATFORM_SHORT_LABELS[platform as CampaignPlatform] ?? platform);

export function campaignFigures(row: CampaignFigures): MobileFigures {
  const cost = costs(row);
  const money = (minor: number | null) => (minor === null || !cost.currency ? null : formatMoney(minor, cost.currency));
  return {
    leads: row.leads, qualified: row.qualified, won: row.won,
    spend: row.spend.map(item => formatMoney(item.amountMinor, item.currency)).join(" + ") || null,
    costPerLead: money(cost.perLead), costPerQualified: money(cost.perQualified), costPerWon: money(cost.perWon),
  };
}

const toCampaignRow = (row: CampaignRow): MobileCampaignRow => ({
  key: row.key, name: row.name, platform: platformLabel(row.platform), channel: channelLabel(row.channel), status: row.status ? CAMPAIGN_STATUS_LABELS[row.status] : null, ...campaignFigures(row),
});

/** The parts of the web's getCampaignsPage result the app shows. */
export interface CampaignListSource { organization: { id: string }; period: { from: string; to: string }; rows: CampaignRow[]; totals: CampaignFigures }
export const toMobileCampaignList = (data: CampaignListSource): MobileCampaignList => ({
  companyId: data.organization.id, from: data.period.from, to: data.period.to, totals: campaignFigures(data.totals), campaigns: data.rows.map(toCampaignRow),
});

/** The parts of the web's getCampaignPage result the app shows: no ad platform IDs, no choices for editing. */
export interface CampaignSource {
  organization: { id: string }; period: { from: string; to: string }; row: CampaignRow; channels: { channel: string; leads: number }[];
  record: {
    startsOn: string | null; endsOn: string | null; budgetMinor: number | null; currency: string; ownerName: string | null; notes: string | null;
    entries: { id: string; source: string; spentFrom: string; spentTo: string; amountMinor: number; currency: string; note: string | null }[];
  } | null;
}
export function toMobileCampaign(data: CampaignSource): MobileCampaign {
  const { record } = data;
  return {
    companyId: data.organization.id, from: data.period.from, to: data.period.to, campaign: toCampaignRow(data.row),
    details: record ? {
      startsOn: record.startsOn, endsOn: record.endsOn, budget: record.budgetMinor === null ? null : formatMoney(record.budgetMinor, record.currency), owner: record.ownerName, notes: record.notes,
    } : null,
    entries: (record?.entries ?? []).map(entry => ({
      id: entry.id, from: entry.spentFrom, to: entry.spentTo, amount: formatMoney(entry.amountMinor, entry.currency),
      source: entry.source === "MANUAL" ? "By hand" : entry.source.charAt(0) + entry.source.slice(1).toLowerCase(), note: entry.note,
    })),
    channels: data.channels.map(row => ({ label: channelLabel(row.channel) ?? row.channel, count: row.leads })),
  };
}
