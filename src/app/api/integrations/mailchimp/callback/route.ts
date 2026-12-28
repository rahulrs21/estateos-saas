import { mailchimpCallbackResponse } from "@/modules/integrations/server/mailchimp-http";

/** Mailchimp's return after sign-in (authenticated by the sealed state cookie). */
export const GET = (request: Request) => mailchimpCallbackResponse(request);
