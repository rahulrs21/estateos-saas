import { resendResponse } from "@/modules/integrations/server/http";

/** Sends a failed delivery again. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return resendResponse(request, (await params).id);
}
