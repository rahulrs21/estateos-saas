import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileLeadDeals } from "@/modules/mobile/server/deals";

/** A lead's deals for the mobile app, and what a new one starts with. */
export async function GET(request: Request, { params }: { params: Promise<{ leadId: string }> }) {
  await connection();
  return crmReadResponse(request, mobileLeadDeals, await params);
}
