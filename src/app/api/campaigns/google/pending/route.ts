import { pendingResponse } from "@/modules/campaigns/server/google-http";

/** Phase 7F.4a: the Google Ads accounts from the last sign-in, to choose from (no token). */
export async function GET(request: Request) { return pendingResponse(request); }
