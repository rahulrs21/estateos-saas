import { connection } from "next/server";
import { listMyTasks } from "@/modules/automations/server/tasks";
import { crmReadResponse } from "@/modules/leads/server/http";
import { toMobileTasks } from "@/modules/mobile/tasks";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";

/** The member's open tasks for the mobile app: the web's own read, as the signed-in member. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, async () => {
    const context = await requireActiveOrganizationRequest();
    return toMobileTasks(context.organizationId, await listMyTasks(context));
  });
}
