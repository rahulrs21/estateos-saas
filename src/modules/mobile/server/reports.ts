import "server-only";

import type { z } from "zod";

import { getCampaignPage, getCampaignsPage } from "@/modules/campaigns/server/service";
import type { CommunicationReportView } from "@/modules/communications/server/reports";
import { DASHBOARD_TIME_ZONE, isCalendarDate } from "@/modules/dashboard/dashboard-model";
import { getLeadAnalytics } from "@/modules/lead-capture/server/reports";
import { WorkspaceError } from "@/modules/organizations/server/errors";

import { leadReportBucket, reportDates, toMobileCampaign, toMobileCampaignList, toMobileLeadReport, type mobileCallReportSchema } from "../reports";

// Compile-time guard: the app reads the calls and meetings report straight from the web's endpoint.
const callReportFits = (view: CommunicationReportView): z.input<typeof mobileCallReportSchema> => view;
void callReportFits;

const query = (input: unknown) => (typeof input === "object" && input !== null ? input : {}) as Record<string, string | undefined>;

/** GET /api/mobile/reports/leads: the web's lead report, with its own checks of the period, the filters and the member. */
export async function mobileLeadReport(input: unknown) {
  const { from, to, ...filters } = query(input);
  // Both or neither, so the chart's step always fits the period.
  const dates = from || to ? { from: from ?? "", to: to ?? "" } : reportDates("30d", new Date());
  if (!isCalendarDate(dates.from) || !isCalendarDate(dates.to)) throw new WorkspaceError("INVALID_INPUT", 400, "Choose a start and an end date.");
  return toMobileLeadReport(await getLeadAnalytics({ ...filters, ...dates, timeZone: DASHBOARD_TIME_ZONE, bucket: leadReportBucket(dates.from, dates.to) }));
}

/** GET /api/mobile/campaigns: campaigns and spend, for owners, administrators and managers (checked by the web's service). */
export async function mobileCampaigns(input: unknown) {
  return toMobileCampaignList(await getCampaignsPage(query(input)));
}

/** GET /api/mobile/campaigns/detail?key=: one campaign. The key is a name from an ad platform, so it travels in the query. */
export async function mobileCampaign(input: unknown) {
  const { key = "", ...period } = query(input);
  return toMobileCampaign(await getCampaignPage(key, period));
}
