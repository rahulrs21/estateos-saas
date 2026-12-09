import "server-only";

import { readCompanyWorkspace } from "@/modules/organizations/server/workspace";
import { toMeView, type MeView } from "../api";

/** The signed-in person and their companies, for the mobile app (GET /api/me). */
export async function readMe(): Promise<MeView> {
  return toMeView(await readCompanyWorkspace());
}
