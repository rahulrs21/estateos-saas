import { syncResponse } from "@/modules/campaigns/server/google-http";

export async function POST(request: Request, { params }: { params: Promise<{ accountId: string }> }) { return syncResponse(request, (await params).accountId); }
