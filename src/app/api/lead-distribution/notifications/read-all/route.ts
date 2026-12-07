import { crmMutationResponse } from "@/modules/leads/server/http";
import { markAllNotificationsRead } from "@/modules/leads/distribution/service";

export async function POST(request: Request) {
  return crmMutationResponse(request, markAllNotificationsRead);
}
