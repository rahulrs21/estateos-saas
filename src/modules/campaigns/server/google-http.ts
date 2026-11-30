import "server-only";

import { connection } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit/server";
import { read, write } from "@/modules/communications/server/http";
import {
  completeGoogleAdsConnect, connectGoogleAdsAccounts, disconnectGoogleAdsAccount, listGoogleAdsAccounts, pendingGoogleAdsAccounts, startGoogleAdsConnect, syncGoogleAdsAccountNow,
  type GoogleAdsConnectOutcome,
} from "./google-ads";

/*
 * Phase 7F.4a: Google Ads account endpoints (docs/CAMPAIGNS_PLAN.md). Reads need a verified session; changes also need
 * same-origin, the CSRF token and the company header matching the session's company. OWNER or ADMIN only (checked in
 * google-ads.ts and again by each database operation).
 */

const SYNC_LIMIT = { scope: "campaigns.google.sync.member", limit: 6, windowSeconds: 60 };
const LIST_LIMIT = { scope: "campaigns.google.pending.member", limit: 10, windowSeconds: 60 };

export const accountsResponse = (request: Request) => read(request, "campaigns.google.accounts", context => listGoogleAdsAccounts(context));
export const connectResponse = (request: Request) => write(request, "campaigns.google.connect", context => startGoogleAdsConnect(context));
export const pendingResponse = (request: Request) => read(request, "campaigns.google.pending", async context => {
  await enforceRateLimit([{ rule: LIST_LIMIT, subject: context.membership.id }], "Please wait a moment before loading the accounts again.");
  return pendingGoogleAdsAccounts(context);
});
export const chooseResponse = (request: Request) => write(request, "campaigns.google.choose", (context, body) => connectGoogleAdsAccounts(context, body));
export const syncResponse = (request: Request, id: string) => write(request, "campaigns.google.sync", async context => {
  await enforceRateLimit([{ rule: SYNC_LIMIT, subject: context.membership.id }], "Please wait a moment before syncing again.");
  return syncGoogleAdsAccountNow(context, id);
});
export const disconnectResponse = (request: Request, id: string) => write(request, "campaigns.google.disconnect", context => disconnectGoogleAdsAccount(context, id));

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

/** Google's return: a small page that says what happened and forwards to Ad accounts, where the owner chooses the accounts. */
export async function callbackResponse(request: Request) {
  await connection();
  let outcome: GoogleAdsConnectOutcome;
  try { outcome = await completeGoogleAdsConnect(new URL(request.url)); }
  catch (error) {
    console.error(JSON.stringify({ event: "campaigns.google.connect_failed", name: error instanceof Error ? error.name : typeof error }));
    outcome = { ok: false, code: "ERROR", message: "Google Ads could not be connected. Try again in a moment." };
  }
  if (!outcome.ok) console.warn(JSON.stringify({ event: "campaigns.google.connect_refused", code: outcome.code }));
  const target = outcome.ok ? "/workspace/marketing/ad-accounts?google=choose" : `/workspace/marketing/ad-accounts?google=failed&reason=${encodeURIComponent(outcome.code)}`;
  const title = outcome.ok ? "Signed in to Google Ads" : "Google Ads not connected";
  const line = outcome.ok ? `${outcome.accounts} Google Ads ${outcome.accounts === 1 ? "account" : "accounts"} found. Choose which to connect.` : outcome.message;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">${outcome.ok ? `<meta http-equiv="refresh" content="1;url=${target}">` : ""}<title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#fafafa;color:#18181b}main{max-width:32rem;padding:2rem;text-align:center}p{line-height:1.5}a{color:inherit;font-weight:600}</style></head>
<body><main><h1>${title}</h1><p data-testid="google-ads-connect-result">${escapeHtml(line)}</p><p><a href="${target}">Back to ad accounts</a></p></main></body></html>`;
  return new Response(html, { status: outcome.ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
}
