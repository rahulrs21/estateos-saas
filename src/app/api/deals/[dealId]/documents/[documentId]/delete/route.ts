import { deleteDocumentResponse } from "@/modules/deals/server/http";

type Params = { params: Promise<{ dealId: string; documentId: string }> };
export async function POST(request: Request, { params }: Params) {
  const { dealId, documentId } = await params;
  return deleteDocumentResponse(request, dealId, documentId);
}
