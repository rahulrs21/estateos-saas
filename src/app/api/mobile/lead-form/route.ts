import { connection } from "next/server";
import { z } from "zod";
import { crmReadResponse } from "@/modules/leads/server/http";
import { getLeadFormData } from "@/modules/leads/server/views";
import { toMobileLeadForm } from "@/modules/mobile/lead-form";
import { validateInput } from "@/modules/organizations/server/validation";

/**
 * The choices for the mobile lead form, and the lead's values when `leadId` is given. The lead is
 * authorized in the active company first, as for the web's editor.
 */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, async input => {
    const { leadId } = validateInput(z.strictObject({ leadId: z.string().optional() }), input);
    return toMobileLeadForm(await getLeadFormData(leadId));
  });
}
