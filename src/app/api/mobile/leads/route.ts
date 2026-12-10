import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { getLeadsPageData } from "@/modules/leads/server/views";
import { toMobileLeadList } from "@/modules/mobile/leads";

/**
 * One page of leads for the mobile app (docs/MOBILE_APP.md). The filters and paging are the web
 * list's (validated by the same schema); the created-date range defaults to all time.
 */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, async input => toMobileLeadList(await getLeadsPageData({ range: "ALL", ...(input as Record<string, string>) })));
}
