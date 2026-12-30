import { usesAuthorizationHeader } from "@/modules/auth/server/credentials";
import { crmReadResponse } from "@/modules/leads/server/http";
import { listNotifications } from "@/modules/leads/distribution/service";

export async function GET(request: Request) {
  return crmReadResponse(request, input => listNotifications(input, usesAuthorizationHeader(request)));
}
