import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileCampaign } from "@/modules/mobile/server/reports";

/** One campaign (?key=) for the mobile app, view only. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, mobileCampaign);
}
