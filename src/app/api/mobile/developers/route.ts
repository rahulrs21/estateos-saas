import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileDeveloperList } from "@/modules/mobile/server/projects";

/** Developers for the mobile app (docs/MOBILE_APP.md): `search` and `page`. Read-only; the web's inventory rules apply. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, input => mobileDeveloperList(input));
}
