import { shareStatusResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string; feeId: string; shareId: string }> };
export async function POST(request: Request, { params }: Params) {
  const { dealId, feeId, shareId } = await params;
  return shareStatusResponse(request, dealId, feeId, shareId);
}
