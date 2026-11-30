import { accountsResponse, chooseResponse } from "@/modules/campaigns/server/google-http";

/** Phase 7F.4a: the company's connected Google Ads accounts, and connecting the ones chosen after sign-in. */
export async function GET(request: Request) { return accountsResponse(request); }
export async function POST(request: Request) { return chooseResponse(request); }
