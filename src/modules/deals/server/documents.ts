import "server-only";

import { randomUUID } from "node:crypto";
import { getFirebaseAdminStorageBucket } from "@/lib/firebase/admin";
import { cleanFileName, matchesSignature, readBoundedBody } from "@/lib/http/file-upload";
import { AuthRequestError } from "@/modules/auth/server/request-policy";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { canRemoveDocument, checklistFor, checklistState, DOCUMENT_REFUSED_CODE, DOCUMENT_TYPES, inChecklist, isIdentityItem, MAX_DOCUMENT_BYTES, missingDocuments, missingMessage, needsDocumentCheck } from "../documents";
import type { DocumentItem } from "../document-items";
import type { DealStage } from "../model";
import type { DealDocuments, DealFile } from "../types";
import { checklistMarkSchema, dealIdSchema, deleteDocumentSchema, documentDetailsSchema } from "../validation";
import { asServer, isAdministrator, sdk, type Context } from "./data";
import { actor, parse } from "./service-input";
import { canEditDeal, loadDealToChange, type LoadedDeal } from "./views";

/*
 * The documents of a deal. A file lives in the private bucket under the company's own folder and reaches a browser only
 * through documentFile(), which asks the database for access each time and records every opening of an identity document.
 */

/** A file that is still being stored is shown to nobody; an upload that never finished is offered to administrators to delete. */
const UNFINISHED_AFTER = 15 * 60_000;
const notFound = () => new WorkspaceError("NOT_FOUND", 404, "This document was not found, or you cannot open it.");
const isMissing = (error: unknown) => typeof error === "object" && error !== null && "code" in error && (error as { code: unknown }).code === 404;

const loadChecklist = (context: Context, dealId: string) => asServer("DealChecklist", dc => sdk.dealChecklist(dc, { ...actor(context), dealId }));

export async function getDealDocuments(context: Context, { id, deal }: LoadedDeal): Promise<DealDocuments> {
  const canEdit = canEditDeal(context, deal), administers = isAdministrator(context), uid = context.request.user.uid;
  // Files are asked for only on behalf of someone who may open them; the database refuses anyone else.
  const [checklist, rows] = await Promise.all([loadChecklist(context, id), canEdit ? asServer("DealDocuments", dc => sdk.dealDocuments(dc, { ...actor(context), dealId: id })).then(data => data.documents) : []]);
  const received = checklist.received.map(row => row.item), marks = new Map(checklist.marks.map(row => [row.item, row]));
  const file = (row: (typeof rows)[number]): DealFile => ({
    id: canonicalUuid(row.id), item: row.item as DocumentItem, label: row.label ?? null, identity: row.identity, name: row.fileName, contentType: row.contentType, size: row.byteSize, uploadedBy: row.uploadedBy.displayName, uploadedAt: row.createdAt,
    canRemove: canRemoveDocument({ administers, responsible: canEdit, uid }, { open: deal.status === "OPEN" }, { uploadedBy: row.uploadedByUid }),
  });
  const active = rows.filter(row => row.status === "ACTIVE"), own = new Set<string>(checklistFor(deal.dealType).map(entry => entry.item));
  const unfinished = (row: (typeof rows)[number]) => row.status === "DELETING" || (row.status === "PENDING" && Date.now() - Date.parse(row.createdAt) > UNFINISHED_AFTER);
  return {
    canOpen: canEdit,
    items: checklistFor(deal.dealType).map(entry => {
      const state = checklistState(entry, received, [...marks.keys()]), mark = state === "NOT_NEEDED" ? marks.get(entry.item) : undefined;
      return { ...entry, state, reason: mark ? mark.reason : null, markedBy: mark ? mark.markedBy.displayName : null, files: active.filter(row => row.item === entry.item).map(file) };
    }),
    // Also files for a paper that belongs to another kind of deal, when the kind was changed afterwards.
    others: active.filter(row => !own.has(row.item)).map(file),
    removed: rows.filter(row => row.status === "REMOVED").map(file).filter(row => row.canRemove),
    unfinished: administers ? rows.filter(unfinished).map(file) : [],
  };
}

/** Stops a step forward once, naming the missing papers; the person can then go on anyway. */
export async function warnAboutMissing(context: Context, { id, deal }: Pick<LoadedDeal, "id" | "deal">, stage: DealStage, acceptMissing: boolean) {
  if (acceptMissing || !needsDocumentCheck(deal.dealType, deal.stage, stage)) return;
  const { received, marks } = await loadChecklist(context, id);
  const missing = missingDocuments(deal.dealType, stage, received.map(row => row.item), marks.map(row => row.item));
  if (missing.length) throw new WorkspaceError(DOCUMENT_REFUSED_CODE, 409, missingMessage(stage, missing));
}

/** The body is the file itself; what it is comes in the headers. */
export async function addDocument(context: Context, dealId: string, request: Request) {
  const { id, deal } = await loadDealToChange(context, dealId);
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!Object.hasOwn(DOCUMENT_TYPES, contentType)) throw new AuthRequestError("INVALID_FILE_TYPE", 415, "Upload a PDF, JPEG, PNG or WebP file.");
  const decoded = (name: string) => { try { return decodeURIComponent(request.headers.get(name) ?? ""); } catch { throw new WorkspaceError("VALIDATION_ERROR", 400, "The file's details could not be read."); } };
  const details = parse(documentDetailsSchema, { item: decoded("x-document-item"), label: decoded("x-document-label"), identity: decoded("x-document-identity") === "1" });
  if (details.item !== "OTHER" && !inChecklist(deal.dealType, details.item)) throw new WorkspaceError("VALIDATION_ERROR", 400, "This document is not on the checklist of this deal. Reload the page and try again.");
  const fileName = cleanFileName(decoded("x-file-name"));
  const bucket = getFirebaseAdminStorageBucket(), bytes = await readBoundedBody(request, MAX_DOCUMENT_BYTES);
  if (!matchesSignature(bytes, contentType)) throw new AuthRequestError("FILE_SIGNATURE_MISMATCH", 415, "The file's contents do not match its type. Choose a real PDF or photo.");
  const documentId = randomUUID(), scope = { ...actor(context), dealId: id, id: documentId };
  const storagePath = `organizations/${canonicalUuid(context.organizationId)}/deals/${id}/${documentId}.${DOCUMENT_TYPES[contentType]}`;
  await asServer("CreateDealDocument", dc => sdk.createDealDocument(dc, {
    ...scope, item: details.item, label: details.item === "OTHER" ? details.label : null, identity: details.item === "OTHER" ? details.identity : isIdentityItem(details.item), fileName, contentType, byteSize: bytes.byteLength, storagePath,
  }));
  try {
    await bucket.file(storagePath).save(bytes, { resumable: false, metadata: { contentType, cacheControl: "private, no-store" } });
    await asServer("ActivateDealDocument", dc => sdk.activateDealDocument(dc, scope));
  } catch (error) {
    // The row is dropped only once the file is gone: until then an administrator still sees it and can delete it.
    try {
      await bucket.file(storagePath).delete({ ignoreNotFound: true });
      await asServer("DiscardDealDocument", dc => sdk.discardDealDocument(dc, scope));
    } catch { /* keep the original failure */ }
    throw error;
  }
  return { id: documentId };
}

async function loadDocument(context: Context, dealValue: string, value: string) {
  const dealId = dealIdSchema.safeParse(dealValue), id = dealIdSchema.safeParse(value);
  if (!dealId.success || !id.success) throw notFound();
  const scope = { ...actor(context), dealId: dealId.data, id: id.data };
  const { document } = await asServer("GetDealDocument", dc => sdk.getDealDocument(dc, scope));
  if (!document) throw notFound();
  return { scope, document };
}

/** One file for someone who may open it. An identity document is sent only after its opening is recorded. */
export async function documentFile(context: Context, dealId: string, documentId: string) {
  const { scope, document } = await loadDocument(context, dealId, documentId);
  if (document.status !== "ACTIVE") throw notFound();
  let bytes: Buffer;
  try { [bytes] = await getFirebaseAdminStorageBucket().file(document.storagePath).download(); }
  catch (error) { if (isMissing(error)) throw new WorkspaceError("NOT_FOUND", 404, "This file is missing from storage. Remove it and upload it again."); throw error; }
  if (document.identity) await asServer("RecordDealDocumentOpened", dc => sdk.recordDealDocumentOpened(dc, scope));
  return { bytes, contentType: document.contentType, fileName: document.fileName };
}

export async function removeDocument(context: Context, dealId: string, documentId: string) {
  const { scope } = await loadDocument(context, dealId, documentId);
  await asServer("RemoveDealDocument", dc => sdk.removeDealDocument(dc, scope));
  return { id: scope.id };
}
export async function restoreDocument(context: Context, dealId: string, documentId: string) {
  const { scope } = await loadDocument(context, dealId, documentId);
  await asServer("RestoreDealDocument", dc => sdk.restoreDealDocument(dc, scope));
  return { id: scope.id };
}
/** For good: the reason first, then the file, then the record of it. Stopping halfway leaves it listed, to finish later. */
export async function deleteDocument(context: Context, dealId: string, documentId: string, body: unknown) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only an owner or administrator can delete a document for good.");
  const { reason } = parse(deleteDocumentSchema, body), { scope, document } = await loadDocument(context, dealId, documentId);
  await asServer("StartDealDocumentDeletion", dc => sdk.startDealDocumentDeletion(dc, { ...scope, reason }));
  await getFirebaseAdminStorageBucket().file(document.storagePath).delete({ ignoreNotFound: true });
  await asServer("FinishDealDocumentDeletion", dc => sdk.finishDealDocumentDeletion(dc, scope));
  return { id: scope.id };
}

export async function markChecklist(context: Context, dealId: string, body: unknown) {
  const input = parse(checklistMarkSchema, body), { id, deal } = await loadDealToChange(context, dealId), scope = { ...actor(context), dealId: id, item: input.item };
  if (!inChecklist(deal.dealType, input.item)) throw new WorkspaceError("VALIDATION_ERROR", 400, "This document is not on the checklist of this deal. Reload the page and try again.");
  if (input.needed) await asServer("MarkDealDocumentNeeded", dc => sdk.markDealDocumentNeeded(dc, scope));
  else await asServer("MarkDealDocumentNotNeeded", dc => sdk.markDealDocumentNotNeeded(dc, { ...scope, reason: input.reason }));
  return { id };
}
