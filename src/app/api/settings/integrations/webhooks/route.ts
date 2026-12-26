import { createWebhookResponse } from "@/modules/integrations/server/http";

/** Adds a webhook address and returns its signing secret once. */
export const POST = (request: Request) => createWebhookResponse(request);
