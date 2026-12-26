import { connectMailchimpResponse } from "@/modules/integrations/server/mailchimp-http";

/** Starts the sign-in at Mailchimp. */
export const POST = (request: Request) => connectMailchimpResponse(request);
