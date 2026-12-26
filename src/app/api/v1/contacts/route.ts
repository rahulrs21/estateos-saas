import { listContactsResponse } from "@/modules/integrations/server/api";

export const GET = (request: Request) => listContactsResponse(request);
