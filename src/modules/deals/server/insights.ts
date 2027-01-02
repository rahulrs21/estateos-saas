import "server-only";

import { calendarDate, DASHBOARD_TIME_ZONE, previousPeriod, shiftDate, type DashboardPeriod } from "@/modules/dashboard/dashboard-model";
import { localDateStartUtc } from "@/modules/lead-capture/reporting-policy";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { campaignDeals, dealReport, dealRevenue, dealSummary, reportPeriod, SOON_DAYS } from "../insights";
import { asServer, isAdministrator, sdk, type Context } from "./data";

/*
 * Phase 9 D4.1: what deals add up to. Whose deals are counted is decided in the database. Commission is loaded through
 * its own operations and only for owners and administrators, so it is never in anyone else's page.
 */

const actor = (context: Context) => ({ organizationId: context.organizationId, actorUid: context.request.user.uid });
const startOf = (day: string) => localDateStartUtc(day, DASHBOARD_TIME_ZONE).toISOString();
const daysToInstants = (from: string, to: string) => ({ from: startOf(from), to: startOf(shiftDate(to, 1)) });

export async function loadDealSummary(context: Context, period: Pick<DashboardPeriod, "from" | "to" | "days">, now: Date) {
  const today = calendarDate(now);
  const { kinds } = await asServer("DealSummary", dc => sdk.dealSummary(dc, {
    ...actor(context), ...daysToInstants(period.from, period.to), before: startOf(previousPeriod(period).from), today, soon: shiftDate(today, SOON_DAYS),
  }));
  const administers = isAdministrator(context);
  // Links to the list keep to the same deals: without this, it would add colleagues' deals the person has a share in.
  return { ...dealSummary(kinds), administers, own: administers ? null : canonicalUuid(context.membership.id) };
}

export async function getDealReport(params: Record<string, string | string[] | undefined>) {
  const context = await requireActiveOrganizationRequest(), administers = isAdministrator(context);
  const period = reportPeriod(params.from, params.to, calendarDate(new Date())), scope = { ...actor(context), ...daysToInstants(period.from, period.to) };
  const [data, commission] = await Promise.all([
    asServer("DealReport", dc => sdk.dealReport(dc, { ...scope, bucket: period.bucket, timeZone: DASHBOARD_TIME_ZONE })),
    administers ? asServer("DealReportCommission", dc => sdk.dealReportCommission(dc, scope)) : null,
  ]);
  const { agents, ...report } = dealReport(data, period);
  return { period, administers, ...report, agents: administers ? agents : null, commission: commission ? dealRevenue(commission.commission) : null };
}
export type DealReportData = Awaited<ReturnType<typeof getDealReport>>;

/** What campaigns' leads turned into, for owners and administrators; null for everyone else, without asking the database. */
export async function loadCampaignDeals(context: Context, instants: { from: string; to: string }, campaignKey: string | null) {
  if (!isAdministrator(context)) return null;
  const { campaigns } = await asServer("CampaignDeals", dc => sdk.campaignDeals(dc, { ...actor(context), ...instants, campaignKey }));
  return campaignDeals(campaigns);
}
