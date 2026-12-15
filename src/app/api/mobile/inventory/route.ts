import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { mobileInventoryList } from "@/modules/mobile/server/inventory";

/**
 * Inventory for the mobile app (docs/MOBILE_APP.md): `view` (properties or listings), `search`,
 * `propertyStatus`, `listingStatus` and `page`. Read-only; changes stay on the web.
 */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, input => mobileInventoryList(input));
}
