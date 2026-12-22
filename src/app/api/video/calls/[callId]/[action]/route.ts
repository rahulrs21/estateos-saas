import { actionResponse } from "@/modules/video-calls/server/http";

/** join, end, cancel, decline, invite, notes, link or moderate. */
export async function POST(request: Request, {params}: {params: Promise<{callId: string; action: string}>}) {
  const {callId, action} = await params;
  return actionResponse(request, callId, action);
}
