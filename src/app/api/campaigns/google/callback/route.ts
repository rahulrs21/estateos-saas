import { callbackResponse } from "@/modules/campaigns/server/google-http";

/** Phase 7F.4a: Google's return after sign-in (authenticated by the sealed state cookie and PKCE, not the session). */
export async function GET(request: Request) { return callbackResponse(request); }
