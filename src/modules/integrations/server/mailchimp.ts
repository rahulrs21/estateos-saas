import "server-only";

import { randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { openSecret, sealSecret } from "@/modules/inbox/vault";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { connectionProblem, MailchimpError } from "../mailchimp";
import { audienceSchema } from "../validation";
import { asServer, requireAdministrator, rowsOf, sdk, type Context } from "./data";
import { authorizeUrl, exchangeCode, findDataCenter, mailchimpApi, mailchimpClient, mailchimpEnabled, MAILCHIMP_PATH, type Audience } from "./mailchimp-api";
import { setUpWebhook, syncCompany, tokenBinding } from "./mailchimp-sync";

/*
 * Settings → Integrations → Mailchimp: connecting, choosing the audience, disconnecting. OWNER or ADMIN only. The return
 * from Mailchimp is trusted only through a sealed, single-use, 10-minute state cookie bound to the member and company.
 */

const STATE_TTL_MS = 10 * 60_000;
const STATE_BINDING = { purpose: "mailchimp-oauth-state", organizationId: "-", recordId: "-" };
const secure = () => process.env.NODE_ENV === "production";
const stateCookie = () => secure() ? "__Secure-estateos_mailchimp_oauth" : "estateos_mailchimp_oauth";
const cookieOptions = (maxAge: number) => ({ httpOnly: true, secure: secure(), sameSite: "lax" as const, path: MAILCHIMP_PATH, maxAge });
interface ConnectState { v: 1; state: string; uid: string; organizationId: string; expiresAt: number }

export async function startMailchimpConnect(context: Context) {
  requireAdministrator(context);
  const client = mailchimpClient();
  if (!client || !mailchimpEnabled()) throw new WorkspaceError("MAILCHIMP_NOT_CONFIGURED", 409, "Mailchimp is not set up on this server yet. Ask the EstateOS team.");
  const state: ConnectState = { v: 1, state: randomBytes(24).toString("base64url"), uid: context.request.user.uid, organizationId: canonicalUuid(context.organizationId), expiresAt: Date.now() + STATE_TTL_MS };
  (await cookies()).set(stateCookie(), sealSecret(JSON.stringify(state), STATE_BINDING).ciphertext, cookieOptions(STATE_TTL_MS / 1000));
  return { authorizationUrl: authorizeUrl(client.id, state.state) };
}
function openState(value: string | undefined): ConnectState | null {
  if (!value) return null;
  try { const state = JSON.parse(openSecret(value, "k1", STATE_BINDING)) as ConnectState; return state?.v === 1 && state.expiresAt > Date.now() ? state : null; } catch { return null; }
}

export type ConnectOutcome = { ok: true; account: string } | { ok: false; code: string; message: string };
const refused = (code: string, message: string): ConnectOutcome => ({ ok: false, code, message });

/** Mailchimp's return: exchanges the code, reads the account's name and stores the encrypted token. */
export async function completeMailchimpConnect(url: URL): Promise<ConnectOutcome> {
  const store = await cookies();
  const state = openState(store.get(stateCookie())?.value);
  store.set(stateCookie(), "", cookieOptions(0));
  const returned = Buffer.from(url.searchParams.get("state") ?? ""), expected = Buffer.from(state?.state ?? "");
  if (!state || returned.length !== expected.length || !timingSafeEqual(returned, expected)) return refused("STATE_INVALID", "This sign-in could not be confirmed. It may have expired. Start again from Settings, Integrations.");
  if (url.searchParams.get("error")) return refused("DENIED", "The Mailchimp sign-in was cancelled, so nothing was connected.");
  const code = url.searchParams.get("code") ?? "";
  if (!/^[A-Za-z0-9._~-]{8,1024}$/.test(code)) return refused("NO_CODE", "Mailchimp did not return a sign-in code. Please try again.");
  const client = mailchimpClient();
  if (!client || !mailchimpEnabled()) return refused("NOT_CONFIGURED", "Mailchimp is not set up on this server yet.");
  const { organizationId } = state;
  let token: string, dataCenter: string | null, account: { id: string; name: string };
  try {
    token = await exchangeCode(client, code);
    dataCenter = await findDataCenter(token);
    account = await mailchimpApi(token, dataCenter).account();
  } catch (error) {
    const detail = error instanceof MailchimpError ? error.code : "ERROR";
    return refused(`MAILCHIMP_${detail}`.slice(0, 60), `Mailchimp did not accept the sign-in (${detail}). Please try again.`);
  }
  const { connection } = await asServer("MailchimpCredentials", dc => sdk.mailchimpCredentials(dc, { organizationId }));
  const sameAccount = connection?.accountId === account.id && Boolean(connection.audienceId);
  const sealed = sealSecret(token, tokenBinding(organizationId));
  await asServer("SaveMailchimpConnection", dc => sdk.saveMailchimpConnection(dc, {
    organizationId, actorUid: state.uid, accountId: account.id, accountName: account.name, dataCenter, tokenCiphertext: sealed.ciphertext, tokenKeyId: sealed.keyId, sameAccount,
  }));
  if (connection && !sameAccount) await removeOldWebhook(organizationId, connection);
  return { ok: true, account: account.name };
}

interface Stored { tokenCiphertext: string; tokenKeyId: string; dataCenter?: string | null; audienceId?: string | null; webhookId?: string | null }
/** Best effort: a leftover webhook only reaches an address that no longer answers to anybody. */
async function removeOldWebhook(organizationId: string, stored: Stored) {
  if (!stored.webhookId || !stored.audienceId) return;
  try { await mailchimpApi(openSecret(stored.tokenCiphertext, stored.tokenKeyId, tokenBinding(organizationId)), stored.dataCenter ?? null).removeWebhook(stored.audienceId, stored.webhookId); }
  catch (error) { console.warn(JSON.stringify({ event: "mailchimp.webhook_not_removed", organizationId, code: error instanceof MailchimpError ? error.code : "ERROR" })); }
}

export interface MailchimpView {
  enabled: boolean;
  connection: { status: "CHOOSE_AUDIENCE" | "ACTIVE" | "NEEDS_RECONNECT"; account: string; audienceId: string | null; audience: string | null; instantUnsubscribes: boolean; lastSyncedAt: string | null; problem: string | null; connectedBy: string; connectedAt: string } | null;
  counts: { agreed: number; subscribed: number; waiting: number; left: number; failed: number };
  problems: Array<{ contactId: string; name: string; reason: string }>;
}
export async function mailchimpOverview(context: Context): Promise<MailchimpView> {
  requireAdministrator(context);
  const data = await asServer("MailchimpOverview", dc => sdk.mailchimpOverview(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid }));
  const row = data.connection, [counts = {}] = rowsOf([data.counts]);
  const count = (key: string) => Number(counts[key]) || 0;
  return {
    enabled: mailchimpEnabled(),
    connection: row ? {
      status: row.status, account: row.accountName, audienceId: row.audienceId ?? null, audience: row.audienceName ?? null, instantUnsubscribes: Boolean(row.webhookId), lastSyncedAt: row.lastSyncedAt ?? null,
      problem: connectionProblem(row.lastErrorCode ?? null), connectedBy: row.connectedBy.displayName, connectedAt: row.connectedAt,
    } : null,
    counts: { agreed: count("agreed"), subscribed: count("subscribed"), waiting: count("waiting"), left: count("left_audience"), failed: count("failed") },
    problems: data.problems.map(item => ({ contactId: canonicalUuid(item.contactId), name: item.contact.fullName, reason: item.errorDetail ?? "Mailchimp refused this contact." })),
  };
}

const unavailable = (error: unknown) => {
  if (!(error instanceof MailchimpError)) return error;
  return error.kind === "RECONNECT" ? new WorkspaceError("MAILCHIMP_RECONNECT", 409, "Mailchimp no longer accepts EstateOS's access. Connect Mailchimp again.")
    : new WorkspaceError("MAILCHIMP_UNAVAILABLE", 503, "Mailchimp did not answer properly. Please try again in a moment.");
};
async function connected(context: Context) {
  requireAdministrator(context);
  const { connection } = await asServer("MailchimpCredentials", dc => sdk.mailchimpCredentials(dc, { organizationId: context.organizationId }));
  if (!connection) throw new WorkspaceError("CONFLICT", 409, "Mailchimp is not connected. Reload the page.");
  let token: string;
  try { token = openSecret(connection.tokenCiphertext, connection.tokenKeyId, tokenBinding(context.organizationId)); }
  catch { throw new WorkspaceError("MAILCHIMP_RECONNECT", 409, "The saved access to Mailchimp could not be read. Connect Mailchimp again."); }
  return { connection, api: mailchimpApi(token, connection.dataCenter ?? null) };
}

export async function mailchimpAudiences(context: Context): Promise<{ audiences: Audience[] }> {
  const { api } = await connected(context);
  try { return { audiences: await api.audiences() }; } catch (error) { throw unavailable(error); }
}

export async function chooseMailchimpAudience(context: Context, body: unknown) {
  const { connection, api } = await connected(context);
  const input = audienceSchema.safeParse(body);
  if (!input.success) throw new WorkspaceError("VALIDATION_ERROR", 400, input.error.issues[0].message);
  const { audienceId } = input.data, { organizationId } = context;
  if (connection.status === "ACTIVE" && connection.audienceId === audienceId) return { chosen: true };
  // Read from Mailchimp, so only an audience of the connected account can be chosen.
  const audience = await api.audience(audienceId).catch(error => { throw unavailable(error); });
  if (!audience) throw new WorkspaceError("NOT_FOUND", 404, "This audience no longer exists in Mailchimp. Reload the page.");
  const webhook = await setUpWebhook(api, organizationId, audience.id);
  try {
    await asServer("ChooseMailchimpAudience", dc => sdk.chooseMailchimpAudience(dc, { organizationId, actorUid: context.request.user.uid, accountId: connection.accountId, audienceId: audience.id, audienceName: audience.name, ...webhook }));
  } catch (error) {
    if (webhook) await api.removeWebhook(audience.id, webhook.webhookId).catch(() => undefined);
    throw error;
  }
  await removeOldWebhook(organizationId, connection);
  return { chosen: true };
}

/** Sends what is waiting now, for up to 20 seconds; the worker continues with the rest every minute. */
export async function syncMailchimpNow(context: Context) {
  requireAdministrator(context);
  return { counts: await syncCompany(context.organizationId, Date.now() + 20_000) };
}

export async function disconnectMailchimp(context: Context) {
  requireAdministrator(context);
  const { connection } = await asServer("MailchimpCredentials", dc => sdk.mailchimpCredentials(dc, { organizationId: context.organizationId }));
  await asServer("DisconnectMailchimp", dc => sdk.disconnectMailchimp(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid }));
  if (connection) await removeOldWebhook(context.organizationId, connection);
  return { disconnected: true };
}
