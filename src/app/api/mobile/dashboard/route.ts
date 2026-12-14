import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileDashboard } from "@/modules/mobile/server/dashboard";

/** The web dashboard's figures for the mobile app, as the signed-in member (same role rules). */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, input => mobileDashboard(input));
}
