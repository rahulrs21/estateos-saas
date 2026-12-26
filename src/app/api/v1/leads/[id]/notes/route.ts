import { addNoteResponse } from "@/modules/integrations/server/api";

/** Adds a note to a lead. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return addNoteResponse(request, (await params).id);
}
