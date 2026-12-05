import { companyMutationResponse } from "@/modules/organizations/server/http";
import { setMyWallpaper } from "@/modules/preferences/server/service";

/** The signed-in person's own wallpaper (session, origin and CSRF checked). */
export async function PUT(request: Request) {
  return companyMutationResponse(request, setMyWallpaper);
}
