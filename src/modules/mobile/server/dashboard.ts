import "server-only";

import { calendarDate, DASHBOARD_TIME_ZONE, dashboardSections, parseDashboardPeriod } from "@/modules/dashboard/dashboard-model";
import { loadDashboard } from "@/modules/dashboard/server/dashboard-data";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";

import { mobileDashboardRange, toMobileDashboard } from "../dashboard";

/** GET /api/mobile/dashboard: `range` is one of today, 7d, 30d (default), 90d, 1y. */
export async function mobileDashboard(input: unknown) {
  const range = mobileDashboardRange(typeof input === "object" && input !== null && "range" in input ? (input as { range: unknown }).range : undefined);
  const context = await requireActiveOrganizationRequest();
  const period = parseDashboardPeriod({ range }, calendarDate(new Date(), DASHBOARD_TIME_ZONE));
  return toMobileDashboard(context.organizationId, range, dashboardSections(context.membership.role).leadScope, await loadDashboard(period), period);
}
