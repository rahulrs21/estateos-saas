import { mailchimpResponse } from "@/modules/integrations/server/mailchimp-http";

/** The company's Mailchimp connection and counts (OWNER or ADMIN). */
export const GET = (request: Request) => mailchimpResponse(request);
