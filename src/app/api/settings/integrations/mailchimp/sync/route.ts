import { syncMailchimpResponse } from "@/modules/integrations/server/mailchimp-http";

/** Sends waiting contacts now. */
export const POST = (request: Request) => syncMailchimpResponse(request);
