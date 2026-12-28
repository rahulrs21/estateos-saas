import { overviewResponse } from "@/modules/integrations/server/http";

/** Connected apps, API keys and webhooks of the company (OWNER or ADMIN). */
export const GET = (request: Request) => overviewResponse(request);
