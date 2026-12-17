import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileDeveloperDetail } from "@/modules/mobile/server/projects";

type Context = { params: Promise<{ developerId: string }> };

/** One developer for the mobile app, if this member may see inventory (the web's rules). Read-only. */
export async function GET(request: Request, context: Context) {
  await connection();
  const { developerId } = await context.params;
  return crmReadResponse(request, () => mobileDeveloperDetail(developerId));
}
