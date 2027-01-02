import { getDealResponse } from "@/modules/integrations/server/api";

/** One lead. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return getDealResponse(request, (await params).id);
}
