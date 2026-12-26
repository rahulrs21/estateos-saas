import { mailchimpWebhookCheck, mailchimpWebhookResponse } from "@/modules/integrations/server/mailchimp-http";

type Params = { params: Promise<{ key: string }> };

/** Mailchimp's check of the address before it saves the webhook. */
export async function GET(request: Request, { params }: Params) { return mailchimpWebhookCheck(request, (await params).key); }
/** Signed messages about unsubscribes. No session: Mailchimp's signature authenticates the request. */
export async function POST(request: Request, { params }: Params) { return mailchimpWebhookResponse(request, (await params).key); }
