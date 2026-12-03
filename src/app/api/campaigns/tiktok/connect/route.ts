import { connectResponse } from "@/modules/campaigns/server/tiktok-http";

/** Phase 7F.4b: starts TikTok's advertiser authorization (OWNER or ADMIN). */
export async function POST(request: Request) { return connectResponse(request); }
