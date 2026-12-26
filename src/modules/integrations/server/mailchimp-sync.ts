import "server-only";

import { createHash, randomBytes, randomInt } from "node:crypto";
import { getAppOrigin } from "@/modules/auth/server/config";
import { openSecret, sealSecret } from "@/modules/inbox/vault";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { MailchimpError, syncContact, type DueContact, type MemberStore } from "../mailchimp";
import { asServer, rowsOf, sdk, type Row } from "./data";
import { mailchimpApi, mailchimpEnabled, MAILCHIMP_PATH, type MailchimpApi } from "./mailchimp-api";

/*
 * The worker's share of Mailchimp (docs/INTEGRATIONS_PLAN.md#8d-mailchimp): reads who left the audience, then sends the
 * contacts that changed. One worker per company at a time (a lease), at most 3 calls at once of the 10 Mailchimp allows.
 */

const COMPANIES = 500, COMPANIES_AT_ONCE = 4, CONTACTS = 200, CONTACTS_AT_ONCE = 3;
const LEASE_MS = 3 * 60_000, TICK_BUDGET_MS = 25_000;
const HOUR_MS = 3_600_000;
const log = (event: string, facts: Record<string, unknown>) => console.info(JSON.stringify({ event: `mailchimp.${event}`, ...facts }));

const binding = (purpose: string, organizationId: string) => ({ purpose, organizationId: canonicalUuid(organizationId), recordId: canonicalUuid(organizationId) });
export const tokenBinding = (organizationId: string) => binding("mailchimp-token", organizationId);
export const webhookBinding = (organizationId: string) => binding("mailchimp-webhook-secret", organizationId);
export const webhookKeyHash = (key: string) => createHash("sha256").update(key, "utf8").digest("hex");

export interface NewWebhook { webhookId: string; webhookKeyHash: string; webhookSecretCiphertext: string; webhookSecretKeyId: string }
/**
 * Asks Mailchimp to report unsubscribes. Null when it could not be set up, or came without a signing secret: a message
 * that cannot be verified is of no use. The audience is then compared every hour instead of every day.
 */
export async function setUpWebhook(api: MailchimpApi, organizationId: string, audienceId: string): Promise<NewWebhook | null> {
  const key = randomBytes(32).toString("base64url");
  try {
    const created = await api.addWebhook(audienceId, `${getAppOrigin()}${MAILCHIMP_PATH}/webhook/${key}`);
    if (!created.secret) {
      await api.removeWebhook(audienceId, created.id);
      log("webhook_unsigned", { organizationId });
      return null;
    }
    const sealed = sealSecret(created.secret, webhookBinding(organizationId));
    return { webhookId: created.id, webhookKeyHash: webhookKeyHash(key), webhookSecretCiphertext: sealed.ciphertext, webhookSecretKeyId: sealed.keyId };
  } catch (error) {
    log("webhook_not_set_up", { organizationId, code: error instanceof MailchimpError ? error.code : "ERROR" });
    return null;
  }
}

const string = (value: unknown) => typeof value === "string" && value ? value : null;
const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "") : [];
const dueContact = (row: Row): DueContact => ({
  id: String(row.id), fullName: String(row.full_name ?? ""), email: string(row.email), phone: string(row.phone), agreed: row.agreed === true, consentAt: string(row.consent_at),
  sentEmail: string(row.sent_email), state: string(row.state), stateAt: string(row.state_at), sentTags: strings(row.sent_tags),
  checkedAt: string(row.checked_at) && new Date(String(row.checked_at)).toISOString(), changedAt: String(row.changed_at),
  facts: { statuses: strings(row.statuses), sources: strings(row.sources), agents: strings(row.agents) },
});
const readDue = async (organizationId: string) => rowsOf((await asServer("DueMailchimpContacts", dc => sdk.dueMailchimpContacts(dc, { organizationId, limit: CONTACTS }))).contacts).map(dueContact);

function memberStore(organizationId: string, audienceId: string): MemberStore {
  return {
    async save(record) { await asServer("SaveMailchimpMember", dc => sdk.saveMailchimpMember(dc, { organizationId, audienceId, ...record })); },
    async withdraw(email, at) { await asServer("WithdrawConsentFromMailchimp", dc => sdk.withdrawConsentFromMailchimp(dc, { organizationId, email, at })); },
    async sharedByAnother(email, contactId) {
      const { contacts } = await asServer("AgreedMailchimpAddresses", dc => sdk.agreedMailchimpAddresses(dc, { organizationId, emails: [email] }));
      return contacts.some(row => row.marketingConsentEmail === email && canonicalUuid(row.id) !== canonicalUuid(contactId));
    },
  };
}

/** Reads who unsubscribed or bounced since the last look, in case a message from Mailchimp was missed. */
async function compare(api: MailchimpApi, organizationId: string, audienceId: string, since: string, hasWebhook: boolean) {
  const started = Date.now();
  // One hour of overlap: Mailchimp's clock and ours may differ, and reading a change twice does no harm.
  const from = new Date(Date.parse(since) - HOUR_MS).toISOString();
  let until = started;
  for (const status of ["unsubscribed", "cleaned"] as const) {
    for (let offset = 0, page = 0; ; page++) {
      const { members, total } = await api.leftSince(audienceId, status, from, offset);
      const { contacts } = members.length ? await asServer("AgreedMailchimpAddresses", dc => sdk.agreedMailchimpAddresses(dc, { organizationId, emails: members.map(row => row.email) })) : { contacts: [] };
      const agreed = new Set(contacts.map(row => row.normalizedEmail));
      for (const row of members) if (agreed.has(row.email)) {
        if (status === "unsubscribed") await asServer("WithdrawConsentFromMailchimp", dc => sdk.withdrawConsentFromMailchimp(dc, { organizationId, email: row.email, at: row.at }));
        await asServer("SetMailchimpMemberState", dc => sdk.setMailchimpMemberState(dc, { organizationId, email: row.email, state: status === "unsubscribed" ? "UNSUBSCRIBED" : "CLEANED" }));
      }
      offset += members.length;
      if (!members.length || offset >= total) break;
      // Very long lists continue from here next time.
      if (page >= 9) { until = Math.min(until, Date.parse(members[members.length - 1].at)); break; }
    }
  }
  const complete = until === started;
  await asServer("SaveMailchimpComparison", dc => sdk.saveMailchimpComparison(dc, {
    organizationId, audienceId, comparedAt: new Date(until).toISOString(), nextCompareAt: new Date(started + (!complete ? 60_000 : hasWebhook ? 24 * HOUR_MS : HOUR_MS)).toISOString(),
  }));
}

const STOPPED = {
  NEEDS_RECONNECT: { title: "Mailchimp was disconnected", body: "Mailchimp no longer accepts EstateOS's access, so contacts are not being synced. Connect it again in Settings, Integrations." },
  CHOOSE_AUDIENCE: { title: "Mailchimp audience not found", body: "The audience was deleted in Mailchimp, so contacts are not being synced. Choose another one in Settings, Integrations." },
};
async function stop(organizationId: string, status: keyof typeof STOPPED, errorCode: string) {
  log("stopped", { organizationId, status, errorCode });
  // Already stopped or disconnected meanwhile: nothing more to do.
  await asServer("StopMailchimpSync", dc => sdk.stopMailchimpSync(dc, { organizationId, status: sdk.MailchimpConnectionStatus[status], errorCode, ...STOPPED[status] })).catch(() => undefined);
}

export interface SyncCounts { sent: number; unsubscribed: number; keptOut: number; failed: number }
/** One company's turn. Null when there was nothing to do, or another worker is on it. */
export async function syncCompany(organizationId: string, deadline: number): Promise<SyncCounts | null> {
  const { connection } = await asServer("MailchimpCredentials", dc => sdk.mailchimpCredentials(dc, { organizationId }));
  if (!connection || connection.status !== "ACTIVE" || !connection.audienceId) return null;
  const audienceId = connection.audienceId;
  const compareNow = !connection.nextCompareAt || Date.parse(connection.nextCompareAt) <= Date.now();
  if (!compareNow && !(await readDue(organizationId)).length) return null;

  const started = Date.now();
  const { claimed } = await asServer("ClaimMailchimpSync", dc => sdk.claimMailchimpSync(dc, { organizationId, now: new Date(started).toISOString(), leaseUntil: new Date(started + LEASE_MS).toISOString() }));
  if (!claimed) return null;
  const counts: SyncCounts = { sent: 0, unsubscribed: 0, keptOut: 0, failed: 0 };
  let errorCode: string | null = null, stopped = false;
  const stopHere = async (status: keyof typeof STOPPED, code: string) => { stopped = true; await stop(organizationId, status, code); };
  try {
    let token: string;
    try { token = openSecret(connection.tokenCiphertext, connection.tokenKeyId, tokenBinding(organizationId)); }
    catch { await stopHere("NEEDS_RECONNECT", "TOKEN_UNREADABLE"); return counts; }
    const api = mailchimpApi(token, connection.dataCenter ?? null);
    // Without this check a deleted audience would look as if every single person had been removed from it.
    if (!await api.audience(audienceId)) { await stopHere("CHOOSE_AUDIENCE", "AUDIENCE_GONE"); return counts; }
    if (compareNow) {
      let hasWebhook = Boolean(connection.webhookId);
      if (!hasWebhook) {
        const webhook = await setUpWebhook(api, organizationId, audienceId);
        if (webhook) hasWebhook = Boolean((await asServer("SaveMailchimpWebhook", dc => sdk.saveMailchimpWebhook(dc, { organizationId, audienceId, ...webhook }))).saved);
      }
      await compare(api, organizationId, audienceId, connection.lastComparedAt ?? new Date(started).toISOString(), hasWebhook);
    }
    // Read after the comparison, so somebody who just left is not sent.
    const queue = await readDue(organizationId);
    const audience = api.forAudience(audienceId), store = memberStore(organizationId, audienceId);
    let halted: unknown = null;
    await Promise.all(Array.from({ length: Math.min(CONTACTS_AT_ONCE, queue.length) }, async () => {
      for (let row = queue.shift(); row && !halted && Date.now() < deadline; row = queue.shift()) {
        try {
          const result = await syncContact(row, audience, store);
          counts[result === "SENT" ? "sent" : result === "UNSUBSCRIBED" ? "unsubscribed" : result === "KEPT_OUT" ? "keptOut" : "failed"] += 1;
        } catch (error) { halted ??= error; }
      }
    }));
    if (halted) throw halted;
  } catch (error) {
    if (error instanceof MailchimpError && error.kind === "RECONNECT") await stopHere("NEEDS_RECONNECT", error.code);
    // Disconnected, or another audience chosen, while this ran.
    else if (!(error instanceof WorkspaceError && error.code === "CONFLICT")) {
      errorCode = error instanceof MailchimpError ? error.code : "INTERNAL";
      log("sync_halted", { organizationId, code: errorCode, name: error instanceof Error ? error.name : typeof error });
    }
  } finally {
    // Stopping has already given up the lease, and its reason must stay.
    if (!stopped) await asServer("ReleaseMailchimpSync", dc => sdk.releaseMailchimpSync(dc, { organizationId, synced: !errorCode, errorCode })).catch(() => undefined);
  }
  if (counts.failed) log("contacts_refused", { organizationId, count: counts.failed });
  return counts;
}

export async function runMailchimpTick() {
  if (!mailchimpEnabled()) return null;
  const deadline = Date.now() + TICK_BUDGET_MS;
  const queue = (await asServer("ActiveMailchimpConnections", dc => sdk.activeMailchimpConnections(dc, { now: new Date().toISOString(), limit: COMPANIES }))).connections.map(row => canonicalUuid(row.organizationId));
  // In a random order: when time runs out, it is not always the same companies that wait.
  for (let last = queue.length - 1; last > 0; last--) { const other = randomInt(last + 1); [queue[last], queue[other]] = [queue[other], queue[last]]; }
  const total = { companies: 0, sent: 0, unsubscribed: 0, keptOut: 0, failed: 0 };
  await Promise.all(Array.from({ length: Math.min(COMPANIES_AT_ONCE, queue.length) }, async () => {
    for (let organizationId = queue.shift(); organizationId && Date.now() < deadline; organizationId = queue.shift()) {
      const counts = await syncCompany(organizationId, deadline).catch(error => {
        console.error(JSON.stringify({ event: "mailchimp.sync_failed", name: error instanceof Error ? error.name : typeof error }));
        return null;
      });
      if (!counts) continue;
      total.companies += 1;
      for (const key of ["sent", "unsubscribed", "keptOut", "failed"] as const) total[key] += counts[key];
    }
  }));
  return total;
}
