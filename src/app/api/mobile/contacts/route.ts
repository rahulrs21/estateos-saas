import { connection } from "next/server";
import { getContactsPageData } from "@/modules/contacts/server/views";
import { crmReadResponse } from "@/modules/leads/server/http";
import { toMobileContactList } from "@/modules/mobile/contacts";

/**
 * One page of contacts for the mobile app (docs/MOBILE_APP.md): `search` and `page`, validated like
 * the web's Contacts page. Visibility is the web's (see src/modules/mobile/contacts.ts). Read-only.
 */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, async input => toMobileContactList(await getContactsPageData(input as Record<string, string>)));
}
