import { accountsResponse, chooseResponse } from "@/modules/campaigns/server/tiktok-http";

/** Phase 7F.4b: the company's connected TikTok ad accounts, and connecting the ones chosen after authorization. */
export async function GET(request: Request) { return accountsResponse(request); }
export async function POST(request: Request) { return chooseResponse(request); }
