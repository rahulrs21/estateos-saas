import { moveViewingResponse } from "@/modules/calendar/server/http";

export async function POST(request: Request, { params }: { params: Promise<{ leadId: string; viewingId: string }> }) {
  const { leadId, viewingId } = await params;
  return moveViewingResponse(request, leadId, viewingId);
}
