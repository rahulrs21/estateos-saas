import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileDealDetail } from "@/modules/mobile/server/deals";

/** One deal for the mobile app, read as the signed-in member. */
export async function GET(request: Request, { params }: { params: Promise<{ dealId: string }> }) {
  await connection();
  return crmReadResponse(request, mobileDealDetail, await params);
}
