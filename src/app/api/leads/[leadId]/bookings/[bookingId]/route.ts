import { answerBookingResponse } from "@/modules/calendar/server/http";

export async function POST(request: Request, { params }: { params: Promise<{ leadId: string; bookingId: string }> }) {
  const { leadId, bookingId } = await params;
  return answerBookingResponse(request, leadId, bookingId);
}
