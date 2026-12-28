import { connectionWebhookAddressResponse } from "@/modules/inbox/server/http";

/** A Gupshup channel's secret webhook address, shown to an owner or administrator on request (POST, so it is never cached or prefetched). */
export async function POST(request: Request, {params}: {params: Promise<{connectionId: string}>}) {
  return connectionWebhookAddressResponse(request, (await params).connectionId);
}
