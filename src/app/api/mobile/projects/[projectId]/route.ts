import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileProjectDetail } from "@/modules/mobile/server/projects";

type Context = { params: Promise<{ projectId: string }> };

/** One project for the mobile app, if this member may see inventory (the web's rules). Read-only. */
export async function GET(request: Request, context: Context) {
  await connection();
  const { projectId } = await context.params;
  return crmReadResponse(request, () => mobileProjectDetail(projectId));
}
