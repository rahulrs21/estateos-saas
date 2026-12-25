import { connection } from "next/server";
import { requestClientIp } from "@/lib/rate-limit/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileInventoryMap } from "@/modules/mobile/server/inventory";

/**
 * The Inventory map in the mobile app (docs/MOBILE_APP.md): the list's filters, and the visible
 * area (`south`, `north`, `west`, `east`) when there are many pins. Read-only.
 */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, input => mobileInventoryMap(input, requestClientIp(request)));
}
