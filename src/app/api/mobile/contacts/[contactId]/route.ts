import { connection } from "next/server";
import { getContactPageData } from "@/modules/contacts/server/views";
import { crmReadResponse } from "@/modules/leads/server/http";
import { toMobileContactDetail } from "@/modules/mobile/contacts";

type Context = { params: Promise<{ contactId: string }> };

/** One contact for the mobile app, if this member may see it (the web's rules). Read-only. */
export async function GET(request: Request, context: Context) {
  await connection();
  const { contactId } = await context.params;
  return crmReadResponse(request, async () => toMobileContactDetail(await getContactPageData(contactId)));
}
