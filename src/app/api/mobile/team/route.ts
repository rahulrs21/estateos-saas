import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileTeam } from "@/modules/mobile/server/team";

/** Team members or invitations (?view=invitations) for the mobile app; owners and administrators only. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, mobileTeam);
}
