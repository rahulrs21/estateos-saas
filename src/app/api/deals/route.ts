import { createDealResponse } from "@/modules/deals/server/http";

export const POST = (request: Request) => createDealResponse(request);
