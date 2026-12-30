import { cookies } from "next/headers";
import { authJson } from "@/modules/auth/server/http";
import { authCookies, getAppOrigin } from "@/modules/auth/server/config";
import { getSession } from "@/lib/auth/session";
import { getFirebaseAdminStorageBucket } from "@/lib/firebase/admin";
import { cleanFileName, matchesSignature, readBoundedBody } from "@/lib/http/file-upload";
import { AuthRequestError, validateMutationRequest } from "@/modules/auth/server/request-policy";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { leadErrorResponse } from "@/modules/leads/server/http";
import { createInventoryMediaRecord, updateInventoryMediaStatus } from "@/modules/inventory/server/service";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export async function POST(request: Request) {
  let created: {id: string; storagePath: string} | null = null;
  try {
    const cookieStore = await cookies();
    validateMutationRequest(request, {origin: getAppOrigin(), csrfToken: cookieStore.get(authCookies().csrf.name)?.value});
    if (!await getSession()) throw new WorkspaceError("UNAUTHENTICATED", 401, "Sign in to continue.");
    const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(contentType)) {
      throw new AuthRequestError("INVALID_FILE_TYPE", 415, "Upload a JPEG, PNG, WebP image or PDF.");
    }
    const parentType = request.headers.get("x-inventory-parent-type");
    const parentId = request.headers.get("x-inventory-parent-id");
    const mediaKind = request.headers.get("x-inventory-media-kind");
    const fileName = cleanFileName(request.headers.get("x-file-name"));
    if (!parentId || !["properties", "projects", "floor-plans"].includes(parentType ?? "")) throw new AuthRequestError("INVALID_MEDIA_PARENT", 400, "Choose a valid inventory record for this file.");
    const image = contentType.startsWith("image/");
    const permittedKinds = parentType === "properties"
      ? ["PROPERTY_PHOTO", "BROCHURE", "DOCUMENT"]
      : parentType === "projects" ? ["BROCHURE", "FLOOR_PLAN", "DOCUMENT"] : ["FLOOR_PLAN", "DOCUMENT"];
    if (!mediaKind || !permittedKinds.includes(mediaKind) || (image && mediaKind === "DOCUMENT")) {
      throw new AuthRequestError("INVALID_MEDIA_KIND", 400, "That file type does not match the selected inventory document type.");
    }
    const bucket = getFirebaseAdminStorageBucket();
    const bytes = await readBoundedBody(request, MAX_UPLOAD_BYTES);
    if (!matchesSignature(bytes, contentType)) throw new AuthRequestError("FILE_SIGNATURE_MISMATCH", 415, "The file contents do not match the selected file type.");
    const organizationId = request.headers.get("x-estateos-organization");
    created = await createInventoryMediaRecord({parentType, parentId, fileName, contentType, byteSize: bytes.byteLength, mediaKind}, organizationId);
    try {
      await bucket.file(created.storagePath).save(bytes, {
        resumable: false,
        metadata: {contentType, cacheControl: "private, no-store", metadata: {estateosMediaId: created.id}},
      });
      await updateInventoryMediaStatus(created.id, "PENDING", "ACTIVE", organizationId);
    } catch (error) {
      try { await bucket.file(created.storagePath).delete({ignoreNotFound: true}); } catch { /* cleanup retries use the PENDING row */ }
      try { await updateInventoryMediaStatus(created.id, "PENDING", "DELETED", organizationId); } catch { /* keep the original failure */ }
      throw error;
    }
    return authJson({data: {id: created.id, fileName, mediaKind, contentUrl: `/api/inventory/media/${created.id}/content`}}, 201);
  } catch (error) { return leadErrorResponse(error); }
}

