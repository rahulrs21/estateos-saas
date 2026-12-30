import { addDealPartyResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string }> };
export async function POST(request: Request, { params }: Params) {
  const { dealId } = await params;
  return addDealPartyResponse(request, dealId);
}
