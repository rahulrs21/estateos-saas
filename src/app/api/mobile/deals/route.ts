import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileDealList } from "@/modules/mobile/server/deals";

/** The web's list of deals for the mobile app, read as the signed-in member. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, mobileDealList);
}
