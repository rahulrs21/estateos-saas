import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileCampaigns } from "@/modules/mobile/server/reports";

/** Campaigns with their spend and leads for the mobile app, view only. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, mobileCampaigns);
}
