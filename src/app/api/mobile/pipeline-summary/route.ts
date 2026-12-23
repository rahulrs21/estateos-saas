import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobilePipelineSummary } from "@/modules/mobile/server/pipeline-summary";

/** The member's last AI pipeline summary, for the mobile app; asking for a new one is the web's POST. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, () => mobilePipelineSummary());
}
