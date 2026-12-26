import { mailchimpAudiencesResponse } from "@/modules/integrations/server/mailchimp-http";

/** The audiences of the connected Mailchimp account. */
export const GET = (request: Request) => mailchimpAudiencesResponse(request);
