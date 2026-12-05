import { connection } from "next/server";
import { deepgramTokenResponse } from "@/modules/ai/server/voice";

// Returns a short-lived provider token; API keys never leave the server.
export async function POST(request: Request) {
  await connection();
  return deepgramTokenResponse(request);
}
