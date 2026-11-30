import { leadAiCallResponse } from "@/modules/ai-calls/server/http";

export async function GET(request: Request, {params}: {params: Promise<{leadId: string}>}) {
  return leadAiCallResponse(request, (await params).leadId);
}
