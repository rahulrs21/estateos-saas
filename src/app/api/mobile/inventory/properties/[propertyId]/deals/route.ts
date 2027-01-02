import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobilePropertyDeals } from "@/modules/mobile/server/deals";

/** The deals on a property that the signed-in member may open. */
export async function GET(request: Request, { params }: { params: Promise<{ propertyId: string }> }) {
  await connection();
  return crmReadResponse(request, mobilePropertyDeals, await params);
}
