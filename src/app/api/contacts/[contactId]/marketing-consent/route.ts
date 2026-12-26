import { marketingConsentResponse } from "@/modules/integrations/server/mailchimp-http";

/** Records or withdraws a contact's consent to marketing email (OWNER or ADMIN). */
export async function POST(request: Request, { params }: { params: Promise<{ contactId: string }> }) { return marketingConsentResponse(request, (await params).contactId); }
