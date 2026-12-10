import { read } from "@/modules/communications/server/http";
import { getConversation } from "@/modules/inbox/server/conversations";
import { listReplies } from "@/modules/inbox/server/outbound";
import { toMobileConversation } from "@/modules/mobile/inbox";

type Params = { params: Promise<{ conversationId: string }> };

/** One conversation and what its message box may do, decided as for the web's reply panel. */
export async function GET(request: Request, { params }: Params) {
  const { conversationId } = await params;
  return read(request, "mobile.inbox.get", async context => {
    const [conversation, replies] = await Promise.all([getConversation(context, conversationId), listReplies(context, conversationId)]);
    return toMobileConversation(context.organizationId, conversation, replies);
  });
}
