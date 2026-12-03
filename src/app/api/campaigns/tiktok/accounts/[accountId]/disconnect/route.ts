import { disconnectResponse } from "@/modules/campaigns/server/tiktok-http";

export async function POST(request: Request, { params }: { params: Promise<{ accountId: string }> }) { return disconnectResponse(request, (await params).accountId); }
