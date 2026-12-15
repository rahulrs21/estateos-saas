import { connection } from "next/server";
import { z } from "zod";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileLeadInsights } from "@/modules/mobile/server/lead-insights";
import { validateInput } from "@/modules/organizations/server/validation";

type Context = { params: Promise<{ leadId: string }> };

/** Lead detail's AI card and Best Match for the mobile app; advisory, read-only. */
export async function GET(request: Request, context: Context) {
  await connection();
  const identifiers = await context.params;
  return crmReadResponse(request, async input => {
    const { leadId } = validateInput(z.strictObject({ leadId: z.string() }), input);
    return mobileLeadInsights(leadId);
  }, identifiers);
}
