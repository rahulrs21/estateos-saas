import "server-only";

import { connection } from "next/server";
import { enforceRateLimit, requestClientIp } from "@/lib/rate-limit/server";
import { read, write } from "@/modules/communications/server/http";
import { readBody } from "@/modules/communications/server/webhooks";
import { openSecret } from "@/modules/inbox/vault";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { verifyWebhookSignature } from "../keys";
import { parseMailchimpEvent } from "../mailchimp";
import { asServer, sdk } from "./data";
import { chooseMailchimpAudience, completeMailchimpConnect, disconnectMailchimp, mailchimpAudiences, mailchimpOverview, startMailchimpConnect, syncMailchimpNow, type ConnectOutcome } from "./mailchimp";
import { webhookBinding, webhookKeyHash } from "./mailchimp-sync";
import { setMarketingConsent } from "./marketing";

/*
 * Mailchimp endpoints. Reads need a verified session; changes also need same-origin, the CSRF token and the company
 * header. The callback is authenticated by its sealed state cookie, the webhook by Mailchimp's signature.
 */

const SYNC_LIMIT = { scope: "integrations.mailchimp.sync.member", limit: 6, windowSeconds: 60 };
const WEBHOOK_LIMIT = { scope: "integrations.mailchimp.webhook.ip", limit: 1200, windowSeconds: 60 };
const MAX_BODY_BYTES = 64 * 1024;

export const mailchimpResponse = (request: Request) => read(request, "integrations.mailchimp", context => mailchimpOverview(context));
export const mailchimpAudiencesResponse = (request: Request) => read(request, "integrations.mailchimp.audiences", context => mailchimpAudiences(context));
export const connectMailchimpResponse = (request: Request) => write(request, "integrations.mailchimp.connect", context => startMailchimpConnect(context));
export const chooseAudienceResponse = (request: Request) => write(request, "integrations.mailchimp.audience", chooseMailchimpAudience);
export const disconnectMailchimpResponse = (request: Request) => write(request, "integrations.mailchimp.disconnect", context => disconnectMailchimp(context));
export const syncMailchimpResponse = (request: Request) => write(request, "integrations.mailchimp.sync", async context => {
  await enforceRateLimit([{ rule: SYNC_LIMIT, subject: context.membership.id }], "Please wait a moment before syncing again.");
  return syncMailchimpNow(context);
});
export const marketingConsentResponse = (request: Request, contactId: string) => write(request, "contact.marketing_consent", (context, body) => setMarketingConsent(context, contactId, body));

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
/** Mailchimp's return: a small page that says what happened and forwards to the settings screen. */
export async function mailchimpCallbackResponse(request: Request) {
  await connection();
  let outcome: ConnectOutcome;
  try { outcome = await completeMailchimpConnect(new URL(request.url)); }
  catch (error) {
    console.error(JSON.stringify({ event: "mailchimp.connect_failed", name: error instanceof Error ? error.name : typeof error }));
    outcome = { ok: false, code: "ERROR", message: "Mailchimp could not be connected. Try again in a moment." };
  }
  if (!outcome.ok) console.warn(JSON.stringify({ event: "mailchimp.connect_refused", code: outcome.code }));
  const target = "/settings/integrations/mailchimp", title = outcome.ok ? "Mailchimp connected" : "Mailchimp not connected";
  const line = outcome.ok ? `Signed in to ${outcome.account}. Next, check the audience.` : outcome.message;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">${outcome.ok ? `<meta http-equiv="refresh" content="1;url=${target}">` : ""}<title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#fafafa;color:#18181b}main{max-width:32rem;padding:2rem;text-align:center}p{line-height:1.5}a{color:inherit;font-weight:600}</style></head>
<body><main><h1>${title}</h1><p data-testid="mailchimp-connect-result">${escapeHtml(line)}</p><p><a href="${target}">Back to Mailchimp settings</a></p></main></body></html>`;
  return new Response(html, { status: outcome.ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
}

const empty = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
const log = (event: string, facts: Record<string, unknown> = {}) => console.warn(JSON.stringify({ event: `mailchimp.webhook.${event}`, ...facts }));
const KEY = /^[A-Za-z0-9_-]{43}$/;
async function limited(request: Request) {
  try { await enforceRateLimit([{ rule: WEBHOOK_LIMIT, subject: requestClientIp(request) ?? "unknown" }], "Too many requests."); return false; } catch { return true; }
}

/** Mailchimp opens the address once before it saves the webhook. The answer says nothing about whether the address is known. */
export async function mailchimpWebhookCheck(request: Request, key: string) {
  return empty(await limited(request) ? 429 : KEY.test(key) ? 200 : 404);
}
/** Someone unsubscribed, bounced or changed their address. A failure gives 500, so Mailchimp sends it again; handling one twice does no harm. */
export async function mailchimpWebhookResponse(request: Request, key: string) {
  try {
    if (await limited(request)) return empty(429);
    if (!KEY.test(key)) return empty(404);
    const body = await readBody(request, MAX_BODY_BYTES);
    if (body === null) return empty(413);
    const { connection: row } = await asServer("MailchimpConnectionByWebhook", dc => sdk.mailchimpConnectionByWebhook(dc, { webhookKeyHash: webhookKeyHash(key) }));
    if (!row?.webhookSecretCiphertext) return empty(404);
    const organizationId = canonicalUuid(row.organizationId);
    const signature = request.headers.get("x-mailchimp-signature");
    // Mailchimp signs exactly as EstateOS does: "t=<seconds>,v1=<HMAC-SHA256 of t.body>", valid for five minutes.
    if (!verifyWebhookSignature(body, signature, openSecret(row.webhookSecretCiphertext, row.webhookSecretKeyId, webhookBinding(organizationId)), Date.now())) { log("signature_rejected", { organizationId }); return empty(401); }
    const event = parseMailchimpEvent(body);
    if (!event || event.listId !== row.audienceId) return empty(200);
    // The signed moment: the event's own time has no time zone in Mailchimp's documentation.
    const at = new Date(Number(/^t=(\d+)/.exec(signature ?? "")![1]) * 1000).toISOString();
    if (event.type === "unsubscribe") await asServer("WithdrawConsentFromMailchimp", dc => sdk.withdrawConsentFromMailchimp(dc, { organizationId, email: event.email, at }));
    const state = event.type === "unsubscribe" ? "UNSUBSCRIBED" : event.type === "cleaned" ? "CLEANED" : "REMOVED";
    await asServer("SetMailchimpMemberState", dc => sdk.setMailchimpMemberState(dc, { organizationId, email: event.email, state }));
    return empty(200);
  } catch (error) {
    log("unexpected_error", { name: error instanceof Error ? error.name : typeof error });
    return empty(500);
  }
}
