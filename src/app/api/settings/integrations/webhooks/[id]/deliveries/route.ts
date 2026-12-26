import { deliveriesResponse } from "@/modules/integrations/server/http";

/** The latest deliveries of a webhook. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return deliveriesResponse(request, (await params).id);
}
