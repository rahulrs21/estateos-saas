import { connection } from "next/server";
import { z } from "zod";
import { crmReadResponse } from "@/modules/leads/server/http";
import { getLeadDetailData } from "@/modules/leads/server/views";
import { toMobileLeadDetail } from "@/modules/mobile/leads";
import { validateInput } from "@/modules/organizations/server/validation";

type Context = { params: Promise<{ leadId: string }> };

/** One lead for the mobile app. The lead is authorized in the active company, as on the web. */
export async function GET(request: Request, context: Context) {
  await connection();
  const identifiers = await context.params;
  return crmReadResponse(request, async input => {
    const { leadId } = validateInput(z.strictObject({ leadId: z.string() }), input);
    return toMobileLeadDetail(await getLeadDetailData(leadId));
  }, identifiers);
}
