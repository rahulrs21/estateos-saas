import { bucketForDays, fillVolumeSeries, inclusiveDays, isCalendarDate, MAX_CUSTOM_DAYS, shiftDate, type VolumeBucket } from "../dashboard/dashboard-model";
import { DEAL_LOST_LABELS, DEAL_LOST_REASONS, DEAL_TYPES, formatPrice, type DealLostReason, type DealType } from "./model";

/*
 * Phase 9 D4.1: what deals add up to (docs/DEALS_PLAN.md), for the dashboard, the Deals report and the Marketing page.
 * Pure: database rows in, figures out. A sale's price and a year's rent are different things, so their amounts are
 * always kept apart; only the number of deals is counted together. Amounts are fils, in AED.
 */

export interface Figure { count: number; value: number }
export interface Split { sales: Figure; rentals: Figure }

type Row = Record<string, unknown>;
const rowsOf = (value: unknown): Row[] => Array.isArray(value) ? value.filter((row): row is Row => typeof row === "object" && row !== null) : [];
/** A count or a sum of fils (sent as text); 0 when it is missing or not a non-negative whole number. */
const whole = (value: unknown) => { const parsed = Number(value ?? 0); return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0; };
const nothing = (): Split => ({ sales: { count: 0, value: 0 }, rentals: { count: 0, value: 0 } });
export const dealCount = (split: Split) => split.sales.count + split.rentals.count;

/** "AED 2,000,000 in sales" and "AED 120,000 a year in rent", whichever apply. */
export function valueLines(split: Split) {
  return [
    ...(split.sales.count ? [`${formatPrice(split.sales.value)} in sales`] : []),
    ...(split.rentals.count ? [`${formatPrice(split.rentals.value)} a year in rent`] : []),
  ];
}

// --- Dashboard --------------------------------------------------------------------------------------------------

/** Days ahead that count as "completing soon". */
export const SOON_DAYS = 30;
export interface DealSummary { open: Split; won: Split; wonBefore: number; soon: number; overdue: number; approvals: number }

/** One row for sales and one for rentals; a kind without deals has no row. */
export function dealSummary(rows: unknown): DealSummary {
  const summary: DealSummary = { open: nothing(), won: nothing(), wonBefore: 0, soon: 0, overdue: 0, approvals: 0 };
  for (const row of rowsOf(rows)) {
    const kind = row.kind === "RENTAL" ? "rentals" : "sales";
    summary.open[kind] = { count: whole(row.open_count), value: whole(row.open_value) };
    summary.won[kind] = { count: whole(row.won_count), value: whole(row.won_value) };
    summary.wonBefore += whole(row.won_before); summary.soon += whole(row.soon); summary.overdue += whole(row.overdue); summary.approvals += whole(row.approvals);
  }
  return summary;
}

/** What the deals list can be narrowed to, for open deals: the figures above, one by one. */
export const DEAL_DUES = ["soon", "late", "approval"] as const;
export type DealDue = (typeof DEAL_DUES)[number];
export const DEAL_DUE_LABELS: Record<DealDue, string> = { soon: `Due in ${SOON_DAYS} days`, late: "Past expected date", approval: "Waiting for approval" };
export function dueWindow(due: DealDue, today: string): { expectedFrom?: string; expectedTo?: string; askedSince?: string } {
  return due === "soon" ? { expectedFrom: today, expectedTo: shiftDate(today, SOON_DAYS) } : due === "late" ? { expectedTo: shiftDate(today, -1) } : { askedSince: "2000-01-01T00:00:00Z" };
}

// --- Deals report -----------------------------------------------------------------------------------------------

export interface ReportPeriod { from: string; to: string; bucket: VolumeBucket; /** Why the dates in the address were not used. */ problem: string | null }

/** The days a report covers: the last 30 unless both or one date is given. Dates that make no sense are not used, and it says why. */
export function reportPeriod(from: unknown, to: unknown, today: string): ReportPeriod {
  const usual = (problem: string | null): ReportPeriod => ({ from: shiftDate(today, -29), to: today, bucket: "day", problem });
  if (!from && !to) return usual(null);
  if ((from && !isDate(from)) || (to && !isDate(to))) return usual("Choose real dates. Showing the last 30 days.");
  const end = isDate(to) ? to : today, start = isDate(from) ? from : shiftDate(end, -29);
  if (start > end) return usual("The first date must be on or before the last. Showing the last 30 days.");
  const days = inclusiveDays(start, end);
  return days > MAX_CUSTOM_DAYS ? usual(`Choose at most ${MAX_CUSTOM_DAYS} days. Showing the last 30 days.`) : { from: start, to: end, bucket: bucketForDays(days), problem: null };
}
/** isCalendarDate throws on a date such as 2026-13-01, which an address can hold. */
const isDate = (value: unknown): value is string => { try { return isCalendarDate(value); } catch { return false; } };

export interface KindRow extends Figure { type: DealType; lost: number; days: number | null }
export interface WonPoint { date: string; sales: number; salesValue: number; rentals: number; rentalsValue: number }
export interface AgentRow extends Split { id: string; name: string }
export interface DealReport {
  won: Split; lost: number; /** Days from creating a deal to winning it, on average. */ days: number | null;
  kinds: KindRow[]; volume: WonPoint[]; reasons: { label: string; count: number }[]; agents: AgentRow[];
}

const average = (total: number, count: number) => count > 0 ? Math.round(total / count) : null;
const decimal = (value: unknown) => { const parsed = Number(value ?? 0); return Number.isFinite(parsed) && parsed > 0 ? parsed : 0; };
const split = (row: Row): Split => ({ sales: { count: whole(row.sales), value: whole(row.sales_value) }, rentals: { count: whole(row.rentals), value: whole(row.rentals_value) } });

export function dealReport(raw: { kinds?: unknown; volume?: unknown; reasons?: unknown; agents?: unknown }, period: Pick<ReportPeriod, "from" | "to" | "bucket">): DealReport {
  const byType = new Map(rowsOf(raw.kinds).map(row => [row.deal_type, row])), won = nothing();
  let totalDays = 0;
  const kinds = DEAL_TYPES.map((type): KindRow => {
    const row = byType.get(type) ?? {}, count = whole(row.won_count), value = whole(row.won_value), days = decimal(row.won_days), side = type === "RENTAL" ? won.rentals : won.sales;
    side.count += count; side.value += value; totalDays += days;
    return { type, count, value, lost: whole(row.lost_count), days: average(days, count) };
  });
  const points = new Map(rowsOf(raw.volume).map(row => [String(row.bucket).slice(0, 10), split(row)]));
  const reasons = rowsOf(raw.reasons).map(row => ({ label: DEAL_LOST_REASONS.includes(row.reason as DealLostReason) ? DEAL_LOST_LABELS[row.reason as DealLostReason] : "No reason given", count: whole(row.count) }));
  return {
    won, lost: kinds.reduce((sum, row) => sum + row.lost, 0), days: average(totalDays, dealCount(won)), kinds,
    // Every day, week or month of the period, with nothing where no deal was won.
    volume: fillVolumeSeries([], period.from, period.to, period.bucket).map(({ date }) => { const { sales, rentals } = points.get(date) ?? nothing(); return { date, sales: sales.count, salesValue: sales.value, rentals: rentals.count, rentalsValue: rentals.value }; }),
    reasons: reasons.filter(row => row.count > 0),
    agents: rowsOf(raw.agents).map(row => ({ id: String(row.membership_id ?? ""), name: String(row.name || "A member").slice(0, 200), ...split(row) })),
  };
}

export const daysText = (days: number | null) => days === null ? "—" : days === 0 ? "Same day" : days === 1 ? "1 day" : `${days.toLocaleString("en-GB")} days`;

// --- Commission as revenue ----------------------------------------------------------------------------------------

/** What the company earned: its fees without VAT and after the partner broker, before its agents are paid. */
export interface Revenue { earned: number; received: number; /** Won deals nobody has added a fee to yet. */ withoutFee: number }
export function dealRevenue(row: unknown): Revenue {
  const value = (typeof row === "object" && row !== null ? row : {}) as Row;
  return { earned: whole(value.earned), received: whole(value.received), withoutFee: whole(value.without_fee) };
}

export interface CampaignDeals extends Revenue { won: Split; open: Split }
const noDeals = (): CampaignDeals => ({ won: nothing(), open: nothing(), earned: 0, received: 0, withoutFee: 0 });

/** Each campaign's deals, by the campaign's key. */
export function campaignDeals(rows: unknown): Map<string, CampaignDeals> {
  return new Map(rowsOf(rows).flatMap((row): [string, CampaignDeals][] => typeof row.key === "string" && row.key ? [[row.key, {
    won: { sales: { count: whole(row.won_sales), value: whole(row.won_sales_value) }, rentals: { count: whole(row.won_rentals), value: whole(row.won_rentals_value) } },
    open: { sales: { count: whole(row.open_sales), value: whole(row.open_sales_value) }, rentals: { count: whole(row.open_rentals), value: whole(row.open_rentals_value) } },
    ...dealRevenue(row),
  }]] : []));
}
export function sumCampaignDeals(items: (CampaignDeals | undefined)[]): CampaignDeals {
  const add = (one: Split, other: Split): Split => ({ sales: { count: one.sales.count + other.sales.count, value: one.sales.value + other.sales.value }, rentals: { count: one.rentals.count + other.rentals.count, value: one.rentals.value + other.rentals.value } });
  return items.reduce<CampaignDeals>((sum, item) => item ? { won: add(sum.won, item.won), open: add(sum.open, item.open), earned: sum.earned + item.earned, received: sum.received + item.received, withoutFee: sum.withoutFee + item.withoutFee } : sum, noDeals());
}

/** Fils earned for each AED 1 spent. Only when everything was spent in AED: currencies are never converted. */
export function returnPerDirham(earned: number, spend: readonly { currency: string; amountMinor: number }[]) {
  const [only] = spend;
  return only && spend.length === 1 && only.currency === "AED" && only.amountMinor > 0 ? Math.round(earned / only.amountMinor * 100) : null;
}
