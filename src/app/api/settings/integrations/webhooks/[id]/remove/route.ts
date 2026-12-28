import { deleteWebhookResponse } from "@/modules/integrations/server/http";

/** Removes a webhook and its delivery history. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return deleteWebhookResponse(request, (await params).id);
}
