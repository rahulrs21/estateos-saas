import { webhookStatusResponse } from "@/modules/integrations/server/http";

/** Switches a webhook on or off. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return webhookStatusResponse(request, (await params).id);
}
