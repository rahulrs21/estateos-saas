import "server-only";

import { errorResponse, read, readContext, write } from "@/modules/communications/server/http";
import { createFee, removeFee, saveAgentCommission, saveCommissionSettings, setFeeStatus, setShareStatus, updateFee } from "./commission";
import { financeCsv } from "./commission-views";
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
