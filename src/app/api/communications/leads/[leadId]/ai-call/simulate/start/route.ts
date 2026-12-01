import { leadSimulateStartResponse } from "@/modules/ai-calls/server/http";

export async function POST(request: Request, {params}: {params: Promise<{leadId: string}>}) {
  return leadSimulateStartResponse(request, (await params).leadId);
}
