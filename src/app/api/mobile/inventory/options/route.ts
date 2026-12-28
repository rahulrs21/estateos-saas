import { connection } from "next/server";
import { z } from "zod";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileInventoryOptions } from "@/modules/mobile/server/inventory";
import { validateInput } from "@/modules/organizations/server/validation";

/** Who a property or listing can be assigned to, for the mobile app's forms. */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, async input => {
    validateInput(z.strictObject({}), input);
    return mobileInventoryOptions();
  });
}
