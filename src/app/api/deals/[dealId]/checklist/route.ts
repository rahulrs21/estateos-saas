import { checklistResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string }> };
export async function POST(request: Request, { params }: Params) {
  const { dealId } = await params;
  return checklistResponse(request, dealId);
}
