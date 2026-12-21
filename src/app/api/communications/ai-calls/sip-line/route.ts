import { aiSipLineResponse } from "@/modules/ai-calls/server/http";

export async function POST(request: Request) {
  return aiSipLineResponse(request);
}
