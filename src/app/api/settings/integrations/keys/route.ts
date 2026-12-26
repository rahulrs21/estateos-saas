import { createKeyResponse } from "@/modules/integrations/server/http";

/** Creates an API key and returns it once. */
export const POST = (request: Request) => createKeyResponse(request);
