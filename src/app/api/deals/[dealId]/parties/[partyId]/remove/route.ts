import { removeDealPartyResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string; partyId: string }> };
export async function POST(request: Request, { params }: Params) {
  const { dealId, partyId } = await params;
  return removeDealPartyResponse(request, dealId, partyId);
}
