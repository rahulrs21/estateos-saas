import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileProjectList } from "@/modules/mobile/server/projects";

/** Projects for the mobile app (docs/MOBILE_APP.md): `search` and `page`. Read-only; the web's inventory rules apply. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, input => mobileProjectList(input));
}
