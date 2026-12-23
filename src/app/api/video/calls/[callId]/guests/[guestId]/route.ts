import { guestDecisionResponse } from "@/modules/video-calls/server/http";

export async function POST(request: Request, {params}: {params: Promise<{callId: string; guestId: string}>}) {
  const {callId, guestId} = await params;
  return guestDecisionResponse(request, callId, guestId);
}
