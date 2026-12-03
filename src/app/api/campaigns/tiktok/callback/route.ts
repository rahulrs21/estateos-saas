import { callbackResponse } from "@/modules/campaigns/server/tiktok-http";

/** Phase 7F.4b: TikTok's return after authorization (authenticated by the sealed state cookie, not the session). */
export async function GET(request: Request) { return callbackResponse(request); }
