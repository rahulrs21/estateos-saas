import { getLeadResponse } from "@/modules/integrations/server/api";

/** One lead. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return getLeadResponse(request, (await params).id);
}
