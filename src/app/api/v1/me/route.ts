import { meResponse } from "@/modules/integrations/server/api";

/** The company and permissions of the API key (also the connection test). */
export const GET = (request: Request) => meResponse(request);
