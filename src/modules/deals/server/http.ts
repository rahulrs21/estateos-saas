import "server-only";

import { errorResponse, read, readContext, uploadContext, write } from "@/modules/communications/server/http";
import { authJson } from "@/modules/auth/server/http";
import { createFee, removeFee, saveAgentCommission, saveCommissionSettings, setFeeStatus, setShareStatus, updateFee } from "./commission";
import { financeCsv } from "./commission-views";
import { addDocument, deleteDocument, documentFile, markChecklist, removeDocument, restoreDocument } from "./documents";
import { addDealNote, addDealParty, changeDealAgent, createDeal, dealApproval, moveDeal, removeDealParty, updateDeal } from "./service";
import { searchDealProperties } from "./views";

/* Deal endpoints. The company and person come from the verified session; changes also need the CSRF token and company header. */

export const createDealResponse = (request: Request) => write(request, "deals.create", createDeal, 201);
export const updateDealResponse = (request: Request, id: string) => write(request, "deals.update", (context, body) => updateDeal(context, id, body));
export const moveDealResponse = (request: Request, id: string) => write(request, "deals.move", (context, body) => moveDeal(context, id, body));
export const dealApprovalResponse = (request: Request, id: string) => write(request, "deals.approval", (context, body) => dealApproval(context, id, body));
export const dealAgentResponse = (request: Request, id: string) => write(request, "deals.agent", (context, body) => changeDealAgent(context, id, body));
export const addDealPartyResponse = (request: Request, id: string) => write(request, "deals.party.add", (context, body) => addDealParty(context, id, body), 201);
export const removeDealPartyResponse = (request: Request, id: string, partyId: string) => write(request, "deals.party.remove", context => removeDealParty(context, id, partyId));
export const dealNoteResponse = (request: Request, id: string) => write(request, "deals.note", (context, body) => addDealNote(context, id, body), 201);
export const dealPropertiesResponse = (request: Request) => read(request, "deals.properties", searchDealProperties);

export async function addDocumentResponse(request: Request, id: string) {
  try { return authJson({ data: await addDocument(await uploadContext(request), id, request) }, 201); } catch (error) { return errorResponse("deals.document.add", error); }
}
export const removeDocumentResponse = (request: Request, id: string, documentId: string) => write(request, "deals.document.remove", context => removeDocument(context, id, documentId));
export const restoreDocumentResponse = (request: Request, id: string, documentId: string) => write(request, "deals.document.restore", context => restoreDocument(context, id, documentId));
export const deleteDocumentResponse = (request: Request, id: string, documentId: string) => write(request, "deals.document.delete", (context, body) => deleteDocument(context, id, documentId, body));
export const checklistResponse = (request: Request, id: string) => write(request, "deals.checklist", (context, body) => markChecklist(context, id, body));
/** The file itself, never cached. Photos open in the browser; a PDF is always saved, never run inside EstateOS. */
export async function documentContentResponse(request: Request, id: string, documentId: string) {
  try {
    const file = await documentFile(await readContext(request), id, documentId), body = new Uint8Array(file.bytes.byteLength);
    body.set(file.bytes);
    return new Response(body, { headers: {
      "Content-Type": file.contentType, "Content-Length": String(body.byteLength), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": `${file.contentType.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    } });
  } catch (error) { return errorResponse("deals.document.content", error); }
}

export const createFeeResponse = (request: Request, id: string) => write(request, "deals.fee.create", (context, body) => createFee(context, id, body), 201);
export const updateFeeResponse = (request: Request, id: string, feeId: string) => write(request, "deals.fee.update", (context, body) => updateFee(context, id, feeId, body));
export const removeFeeResponse = (request: Request, id: string, feeId: string) => write(request, "deals.fee.remove", (context, body) => removeFee(context, id, feeId, body));
export const feeStatusResponse = (request: Request, id: string, feeId: string) => write(request, "deals.fee.status", (context, body) => setFeeStatus(context, id, feeId, body));
export const shareStatusResponse = (request: Request, id: string, feeId: string, shareId: string) => write(request, "deals.share.status", (context, body) => setShareStatus(context, id, feeId, shareId, body));
export const commissionSettingsResponse = (request: Request) => write(request, "commission.settings", saveCommissionSettings);
export const agentCommissionResponse = (request: Request) => write(request, "commission.agent", saveAgentCommission);

/** The Finance page as a file: the same rows, filters and access. */
export async function financeExportResponse(request: Request) {
  try {
    const context = await readContext(request);
    const { csv, fileName } = await financeCsv(context, Object.fromEntries(new URL(request.url).searchParams));
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return errorResponse("finance.export", error); }
}
