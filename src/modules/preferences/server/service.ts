import "server-only";

import { setMyWallpaper as setMyWallpaperOperation } from "@dataconnect/admin-generated";
import { executeWorkspaceOperation } from "@/lib/firebase/dataconnect";
import { requireProfileRequest } from "@/modules/organizations/server/context";
import { validateInput } from "@/modules/organizations/server/validation";
import { wallpaperSchema } from "../wallpapers";

/**
 * Saves the signed-in person's own wallpaper. Only catalogue ids (or null) pass
 * validation, and the operation writes the caller's profile row only.
 */
export async function setMyWallpaper(input: unknown) {
  const { request } = await requireProfileRequest();
  const { wallpaper } = validateInput(wallpaperSchema, input);
  await executeWorkspaceOperation(() => setMyWallpaperOperation(request.dc, { wallpaper }, request.options), "SetMyWallpaper");
  return { wallpaper };
}
