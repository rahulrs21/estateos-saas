import { listDealsResponse } from "@/modules/integrations/server/api";

export const GET = (request: Request) => listDealsResponse(request);
