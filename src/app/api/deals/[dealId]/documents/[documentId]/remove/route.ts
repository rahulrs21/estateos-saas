import { removeDocumentResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string; documentId: string }> };
export async function POST(request: Request, { params }: Params) {
  const { dealId, documentId } = await params;
  return removeDocumentResponse(request, dealId, documentId);
}
