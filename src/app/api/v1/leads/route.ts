import { createLeadResponse, listLeadsResponse } from "@/modules/integrations/server/api";

export const GET = (request: Request) => listLeadsResponse(request);
/** Creates a lead; an Idempotency-Key makes a repeat safe. */
export const POST = (request: Request) => createLeadResponse(request);
