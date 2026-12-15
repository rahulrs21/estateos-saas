import { connection } from "next/server";
import { z } from "zod";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobilePropertyDetail } from "@/modules/mobile/server/inventory";
import { validateInput } from "@/modules/organizations/server/validation";

type Context = { params: Promise<{ propertyId: string }> };

/** One property for the mobile app, authorized in the active company as on the web. */
export async function GET(request: Request, context: Context) {
  await connection();
  const identifiers = await context.params;
  return crmReadResponse(request, async input => {
    const { propertyId } = validateInput(z.strictObject({ propertyId: z.string() }), input);
    return mobilePropertyDetail(propertyId);
  }, identifiers);
}
