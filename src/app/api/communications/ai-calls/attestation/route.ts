import { aiCallAttestationResponse } from "@/modules/ai-calls/server/http";

export async function POST(request: Request) {
  return aiCallAttestationResponse(request);
}
