import { webhookPostResponse } from "@/modules/inbox/server/http";

/**
 * Gupshup's events (Phase 8E). No session: Gupshup signs nothing, so the random key at the end of the channel's own
 * address is what authenticates the request. Providers that sign use the address without a key.
 */
export async function POST(request: Request, {params}: {params: Promise<{provider: string; connectionId: string; key: string}>}) {
  const {provider, connectionId} = await params;
  if (provider !== "gupshup") return new Response(null, {status: 404, headers: {"Cache-Control": "no-store"}});
  return webhookPostResponse(request, provider, connectionId);
}
