import { read } from "@/modules/communications/server/http";
import { listConversations } from "@/modules/inbox/server/conversations";
import { toMobileInboxList } from "@/modules/mobile/inbox";

/**
 * One page of conversations for the mobile app (docs/MOBILE_APP.md). The web inbox's own read:
 * it runs as the signed-in member, so the database applies the visibility rule. Filters are the
 * web's (`view`, `channel`, `search`, `cursor`).
 */
export async function GET(request: Request) {
  return read(request, "mobile.inbox.list", async (context, query) => toMobileInboxList(context.organizationId, await listConversations(context, query)));
}
