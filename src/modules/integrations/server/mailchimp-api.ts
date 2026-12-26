import "server-only";

import { getAppOrigin } from "@/modules/auth/server/config";
import { vaultConfigured } from "@/modules/inbox/vault";
import { MailchimpError, mailchimpProblem, subscriberHash, type AudienceApi } from "../mailchimp";

/*
 * Calls to Mailchimp's Marketing API (docs/INTEGRATIONS_PLAN.md#8d-mailchimp). The client secret and the companies'
 * tokens stay on the server. Not yet tested with a live account.
 */

const TIMEOUT_MS = 15_000;
export const MAILCHIMP_PATH = "/api/integrations/mailchimp";
export const mailchimpRedirectUri = () => `${getAppOrigin()}${MAILCHIMP_PATH}/callback`;

/** Tests may point both hosts at a local fake server; nothing else is accepted, and never in production. */
function testBase() {
  const value = process.env.MAILCHIMP_TEST_BASE?.trim();
  return value && process.env.NODE_ENV !== "production" && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(value) ? value : null;
}
const loginBase = () => testBase() ?? "https://login.mailchimp.com";
/**
 * The guides show one address for every account, but the API still answers "wrong datacenter", so the account's own
 * address is used whenever Mailchimp tells us which part holds it.
 */
const apiBase = (dataCenter: string | null) => `${testBase() ?? `https://${dataCenter ? `${dataCenter}.` : ""}api.mailchimp.com`}/3.0`;

export function mailchimpClient() {
  const id = process.env.MAILCHIMP_CLIENT_ID?.trim(), secret = process.env.MAILCHIMP_CLIENT_SECRET?.trim();
  return id && secret && /^[A-Za-z0-9_-]{4,100}$/.test(id) && secret.length >= 8 ? { id, secret } : null;
}
export const mailchimpEnabled = () => Boolean(mailchimpClient()) && vaultConfigured();

export function authorizeUrl(clientId: string, state: string) {
  return `${loginBase()}/oauth2/authorize?${new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: mailchimpRedirectUri(), state })}`;
}

async function request(url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try { response = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) }); }
  catch (error) { throw new MailchimpError("WAIT", error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "TIMEOUT" : "NETWORK"); }
  const body = await response.json().catch(() => null) as unknown;
  if (!response.ok) throw mailchimpProblem(response.status, body);
  return { status: response.status, body };
}
const object = (value: unknown): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === "string" && value ? value : null;

export async function exchangeCode(client: { id: string; secret: string }, code: string): Promise<string> {
  const { body } = await request(`${loginBase()}/oauth2/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: client.id, client_secret: client.secret, redirect_uri: mailchimpRedirectUri(), code }).toString(),
  });
  const token = text(object(body).access_token);
  if (!token || token.length > 500) throw new MailchimpError("RECORD", "NO_TOKEN");
  return token;
}
/** Which part of Mailchimp holds the account. The guides no longer mention this address, so doing without it is not an error. */
export async function findDataCenter(token: string): Promise<string | null> {
  try {
    const { body } = await request(`${loginBase()}/oauth2/metadata`, { headers: { Authorization: `OAuth ${token}`, Accept: "application/json" } });
    const value = text(object(body).dc);
    return value && /^[a-z]{2}\d{1,4}$/.test(value) ? value : null;
  } catch { return null; }
}

export interface Audience { id: string; name: string; members: number }
export function mailchimpApi(token: string, dataCenter: string | null) {
  const call = async (method: string, path: string, body?: unknown) => (await request(`${apiBase(dataCenter)}${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })).body;
  const list = (id: string) => `/lists/${encodeURIComponent(id)}`;
  const toAudience = (value: unknown): Audience | null => {
    const row = object(value), id = text(row.id), name = text(row.name);
    return id && /^[A-Za-z0-9]{4,40}$/.test(id) && name ? { id, name: name.slice(0, 200), members: Number(object(row.stats).member_count) || 0 } : null;
  };
  return {
    async account() {
      const row = object(await call("GET", "/?fields=account_id,account_name"));
      const id = text(row.account_id);
      if (!id || id.length > 64) throw new MailchimpError("RECORD", "NO_ACCOUNT");
      return { id, name: (text(row.account_name) ?? "Mailchimp account").slice(0, 200) };
    },
    async audiences(): Promise<Audience[]> {
      const lists = object(await call("GET", "/lists?count=100&fields=lists.id,lists.name,lists.stats.member_count")).lists;
      return (Array.isArray(lists) ? lists : []).flatMap(row => toAudience(row) ?? []);
    },
    /** Null when the audience no longer exists. */
    async audience(id: string): Promise<Audience | null> {
      try { return toAudience(await call("GET", `${list(id)}?fields=id,name,stats.member_count`)); }
      catch (error) { if (error instanceof MailchimpError && error.kind === "NOT_FOUND") return null; throw error; }
    },
    async addWebhook(audienceId: string, url: string): Promise<{ id: string; secret: string | null }> {
      const row = object(await call("POST", `${list(audienceId)}/webhooks`, { url, events: { unsubscribe: true, cleaned: true, upemail: true, subscribe: false, profile: false, campaign: false }, sources: { user: true, admin: true, api: true } }));
      const id = text(row.id);
      if (!id || id.length > 40) throw new MailchimpError("RECORD", "NO_WEBHOOK_ID");
      return { id, secret: text(row.signing_secret) };
    },
    async removeWebhook(audienceId: string, id: string) {
      try { await call("DELETE", `${list(audienceId)}/webhooks/${encodeURIComponent(id)}`); }
      catch (error) { if (!(error instanceof MailchimpError) || error.kind !== "NOT_FOUND") throw error; }
    },
    /** People who unsubscribed or whose address bounced since a moment, oldest change first. */
    async leftSince(audienceId: string, status: "unsubscribed" | "cleaned", since: string, offset: number) {
      const query = new URLSearchParams({ status, since_last_changed: since, sort_field: "last_changed", sort_dir: "ASC", count: "500", offset: String(offset), fields: "members.email_address,members.last_changed,total_items" });
      const page = object(await call("GET", `${list(audienceId)}/members?${query}`));
      return { total: Number(page.total_items) || 0, members: (Array.isArray(page.members) ? page.members : []).flatMap(value => {
        const row = object(value), email = text(row.email_address), at = text(row.last_changed);
        return email && at && Number.isFinite(Date.parse(at)) ? [{ email: email.toLowerCase(), at: new Date(at).toISOString() }] : [];
      }) };
    },
    forAudience(audienceId: string): AudienceApi {
      const member = (email: string) => `${list(audienceId)}/members/${subscriberHash(email)}`;
      return {
        async member(email) {
          try {
            const row = object(await call("GET", `${member(email)}?fields=status,last_changed`)), at = text(row.last_changed);
            return { status: row.status, lastChanged: at && Number.isFinite(Date.parse(at)) ? new Date(at).toISOString() : null };
          } catch (error) { if (error instanceof MailchimpError && error.kind === "NOT_FOUND") return null; throw error; }
        },
        async put(email, { firstName, lastName, phone }) {
          const fields = { ...(firstName ? { FNAME: firstName } : {}), ...(lastName ? { LNAME: lastName } : {}), ...(phone ? { PHONE: phone } : {}) };
          return { status: object(await call("PUT", `${member(email)}?skip_merge_validation=true`, { email_address: email, status_if_new: "subscribed", merge_fields: fields })).status };
        },
        async setTags(email, changes, quiet) { await call("POST", `${member(email)}/tags`, { tags: changes, is_syncing: quiet }); },
        async unsubscribe(email) {
          try { await call("PATCH", member(email), { status: "unsubscribed" }); }
          catch (error) { if (!(error instanceof MailchimpError) || error.kind !== "NOT_FOUND") throw error; }
        },
      };
    },
  };
}
export type MailchimpApi = ReturnType<typeof mailchimpApi>;
