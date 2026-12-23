import { webhookResponse } from "@/modules/video-calls/server/http";

/** LiveKit webhooks: no session; authenticated by LiveKit's signature over the body. */
export async function POST(request: Request) { return webhookResponse(request); }
