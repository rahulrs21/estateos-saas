import { propertyMediaResponse } from "@/modules/inbox/server/http";

/** Phase 7G.2: property files this member may attach (the linked lead's shortlist first, then a search). */
export async function GET(request: Request, {params}: {params: Promise<{conversationId: string}>}) {
  return propertyMediaResponse(request, (await params).conversationId);
}
