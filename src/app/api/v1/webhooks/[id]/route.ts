import { unsubscribeResponse } from "@/modules/integrations/server/api";

/** Ends a subscription made with this key. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return unsubscribeResponse(request, (await params).id);
}
