import { saveBookingLinkResponse } from "@/modules/calendar/server/http";

export async function POST(request: Request, { params }: { params: Promise<{ leadId: string }> }) { return saveBookingLinkResponse(request, (await params).leadId); }
