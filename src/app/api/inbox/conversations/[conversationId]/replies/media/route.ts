import { mediaReplyResponse } from "@/modules/inbox/server/http";

/** Phase 7G.2: a WhatsApp reply with one file, from the member's computer (the raw file) or a property (JSON). */
export async function POST(request: Request, {params}: {params: Promise<{conversationId: string}>}) {
  return mediaReplyResponse(request, (await params).conversationId);
}
