import { leadHandlingResponse } from "@/modules/ai-calls/server/http";

export async function POST(request: Request, {params}: {params: Promise<{leadId: string}>}) {
  return leadHandlingResponse(request, (await params).leadId);
}
