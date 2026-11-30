import { connectResponse } from "@/modules/campaigns/server/google-http";

/** Phase 7F.4a: starts Google's sign-in for Google Ads (OWNER or ADMIN). */
export async function POST(request: Request) { return connectResponse(request); }
