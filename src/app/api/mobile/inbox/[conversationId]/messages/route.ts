import { read } from "@/modules/communications/server/http";
import { listMessages } from "@/modules/inbox/server/conversations";
import { toMobileMessages } from "@/modules/mobile/inbox";

type Params = { params: Promise<{ conversationId: string }> };

/** A page of messages (oldest first), with a cursor to earlier ones (`cursor`). */
export async function GET(request: Request, { params }: Params) {
  const { conversationId } = await params;
  return read(request, "mobile.inbox.messages", async (context, query) => toMobileMessages(await listMessages(context, conversationId, query)));
}
