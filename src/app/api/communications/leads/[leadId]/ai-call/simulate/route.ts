import { leadSimulateResponse } from "@/modules/ai-calls/server/http";

export async function POST(request: Request, {params}: {params: Promise<{leadId: string}>}) {
  return leadSimulateResponse(request, (await params).leadId);
}
