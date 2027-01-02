import { feeStatusResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string; feeId: string }> };
export async function POST(request: Request, { params }: Params) {
  const { dealId, feeId } = await params;
  return feeStatusResponse(request, dealId, feeId);
}
