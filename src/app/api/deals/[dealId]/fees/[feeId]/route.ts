import { updateFeeResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string; feeId: string }> };
export async function PATCH(request: Request, { params }: Params) {
  const { dealId, feeId } = await params;
  return updateFeeResponse(request, dealId, feeId);
}
