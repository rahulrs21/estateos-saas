import { aiCallSettingsResponse, saveAiCallSettingsResponse } from "@/modules/ai-calls/server/http";

export async function GET(request: Request) {
  return aiCallSettingsResponse(request);
}

export async function PUT(request: Request) {
  return saveAiCallSettingsResponse(request);
}
