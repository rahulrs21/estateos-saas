import { chooseAudienceResponse } from "@/modules/integrations/server/mailchimp-http";

/** Chooses the audience contacts are sent to. */
export const POST = (request: Request) => chooseAudienceResponse(request);
