import { listListingsResponse } from "@/modules/integrations/server/api";

export const GET = (request: Request) => listListingsResponse(request);
