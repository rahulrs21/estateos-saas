import { leadSuggestionResponse } from "@/modules/ai-calls/server/http";

export async function POST(request: Request, {params}: {params: Promise<{leadId: string}>}) {
  return leadSuggestionResponse(request, (await params).leadId);
}
