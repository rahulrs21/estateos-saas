import { guestStateResponse } from "@/modules/video-calls/server/http";

export async function GET(request: Request, {params}: {params: Promise<{key: string; guestId: string}>}) {
  const {key, guestId} = await params;
  return guestStateResponse(request, key, guestId);
}
