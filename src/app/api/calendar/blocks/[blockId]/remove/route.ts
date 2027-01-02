import { removeBusyBlockResponse } from "@/modules/calendar/server/http";

export async function POST(request: Request, { params }: { params: Promise<{ blockId: string }> }) {
  return removeBusyBlockResponse(request, (await params).blockId);
}
