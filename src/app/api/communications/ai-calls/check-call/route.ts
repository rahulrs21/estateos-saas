import { aiCheckCallResponse } from "@/modules/ai-calls/server/http";

export async function POST(request: Request) {
  return aiCheckCallResponse(request);
}
