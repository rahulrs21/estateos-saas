import { updateDealResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string }> };
export async function PATCH(request: Request, { params }: Params) {
  const { dealId } = await params;
  return updateDealResponse(request, dealId);
}
