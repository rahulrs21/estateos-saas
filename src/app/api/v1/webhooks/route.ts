import { subscribeResponse } from "@/modules/integrations/server/api";

/** Subscribes an address to one event. */
export const POST = (request: Request) => subscribeResponse(request);
