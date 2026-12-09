import { connection } from "next/server";
import { crmReadResponse } from "@/modules/leads/server/http";
import { readMe } from "@/modules/mobile/server/me";

/** The signed-in person and their companies (docs/MOBILE_APP.md). */
export async function GET(request: Request) {
  await connection();
  return crmReadResponse(request, () => readMe());
}
