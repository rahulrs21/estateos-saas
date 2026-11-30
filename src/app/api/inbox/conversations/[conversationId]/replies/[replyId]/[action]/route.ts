import { replyActionResponse, replyMediaResponse } from "@/modules/inbox/server/http";

type Params = {params: Promise<{conversationId: string; replyId: string; action: string}>};

/** check, submit, decide, cancel or send (anything else is not found). */
export async function POST(request: Request, {params}: Params) {
  const {conversationId, replyId, action} = await params;
  return replyActionResponse(request, conversationId, replyId, action);
}

/** Phase 7G.2: "media" is the reply's file, for its preview (anything else is not found). */
export async function GET(request: Request, {params}: Params) {
  const {conversationId, replyId, action} = await params;
  if (action !== "media") return new Response(null, {status: 404, headers: {"Cache-Control": "no-store"}});
  return replyMediaResponse(request, conversationId, replyId);
}
