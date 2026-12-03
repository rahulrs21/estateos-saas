import { pendingResponse } from "@/modules/campaigns/server/tiktok-http";

/** Phase 7F.4b: the TikTok ad accounts from the last sign-in, to choose from (no token). */
export async function GET(request: Request) { return pendingResponse(request); }
