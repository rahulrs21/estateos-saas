import {
  callReportQuery, campaignQuery, leadReportQuery, mobileCallReportSchema, mobileCampaignListSchema, mobileCampaignSchema, mobileLeadReportSchema, reportDates,
  type CallReportFilters, type CampaignFilters, type LeadReportFilters, type ReportPeriod,
} from "@estateos/shared/mobile";
import { useQuery } from "@tanstack/react-query";

import { useSession } from "@/auth/session";

import { queryString } from "./leads";

/*
 * Reports and campaigns, view only: the web's own figures. The server decides whose a member sees.
 * Keys start with the company ID, so switching company drops them.
 */

export function useLeadReport(companyId: string, filters: LeadReportFilters, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: [companyId, "reports", "leads", filters],
    enabled,
    queryFn: ({ signal }) => api.request(`/api/mobile/reports/leads?${queryString(leadReportQuery(filters, new Date()))}`, { schema: mobileLeadReportSchema, signal }),
  });
}

export function useCallReport(companyId: string, filters: CallReportFilters, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: [companyId, "reports", "calls", filters],
    enabled,
    queryFn: ({ signal }) => api.request(`/api/communications/reports?${queryString(callReportQuery(filters, new Date()))}`, { schema: mobileCallReportSchema, signal }),
  });
}

export function useCampaigns(companyId: string, filters: CampaignFilters, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: [companyId, "campaigns", "list", filters],
    enabled,
    queryFn: ({ signal }) => api.request(`/api/mobile/campaigns?${queryString(campaignQuery(filters, new Date()))}`, { schema: mobileCampaignListSchema, signal }),
  });
}

export function useCampaign(companyId: string, key: string, period: ReportPeriod, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: [companyId, "campaigns", "detail", key, period],
    enabled: enabled && Boolean(key),
    queryFn: ({ signal }) => api.request(`/api/mobile/campaigns/detail?${queryString({ key, ...reportDates(period, new Date()) })}`, { schema: mobileCampaignSchema, signal }),
  });
}
