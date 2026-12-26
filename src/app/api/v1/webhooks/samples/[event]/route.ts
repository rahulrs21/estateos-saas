import { samplesResponse } from "@/modules/integrations/server/api";

/** Example messages for an event, from the company's newest records. */
export async function GET(request: Request, { params }: { params: Promise<{ event: string }> }) {
  return samplesResponse(request, (await params).event);
}
