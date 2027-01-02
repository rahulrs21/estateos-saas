import { documentContentResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string; documentId: string }> };
export async function GET(request: Request, { params }: Params) {
  const { dealId, documentId } = await params;
  return documentContentResponse(request, dealId, documentId);
}
