import { revokeKeyResponse } from "@/modules/integrations/server/http";

/** Revokes an API key and switches off the webhooks made with it. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return revokeKeyResponse(request, (await params).id);
}
