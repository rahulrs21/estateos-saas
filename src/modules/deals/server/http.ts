import "server-only";

import { read, write } from "@/modules/communications/server/http";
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
