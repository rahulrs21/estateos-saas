import { disconnectMailchimpResponse } from "@/modules/integrations/server/mailchimp-http";

/** Disconnects Mailchimp. */
export const POST = (request: Request) => disconnectMailchimpResponse(request);
