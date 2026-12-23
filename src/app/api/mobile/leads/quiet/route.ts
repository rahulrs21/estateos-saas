import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileQuietLeads } from "@/modules/mobile/server/quiet-leads";

/** Open leads with nothing recorded for two weeks, for the mobile app's Today; read as the member. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, () => mobileQuietLeads());
}
