import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileLeadReport } from "@/modules/mobile/server/reports";

/** The web's lead report for the mobile app, read as the signed-in member. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, mobileLeadReport);
}
