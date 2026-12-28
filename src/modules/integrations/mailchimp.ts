import { createHash } from "node:crypto";
import { leadStatusLabels } from "../leads/status";

/*
 * Mailchimp: the rules that need no network or database (docs/INTEGRATIONS_PLAN.md#8d-mailchimp).
 */

export type MemberState = "SENDING" | "SUBSCRIBED" | "PENDING" | "TRANSACTIONAL" | "UNSUBSCRIBED" | "CLEANED" | "ARCHIVED" | "REMOVED";
const STATES: Record<string, MemberState> = { subscribed: "SUBSCRIBED", pending: "PENDING", transactional: "TRANSACTIONAL", unsubscribed: "UNSUBSCRIBED", cleaned: "CLEANED", archived: "ARCHIVED" };
/** Mailchimp's word for a member, or null when it is one EstateOS does not know. */
export const memberState = (status: unknown): MemberState | null => typeof status === "string" ? STATES[status] ?? null : null;
/** Mailchimp may be holding (or about to hold) the person as somebody who can receive email. */
export const mayReceive = (state: string | null) => state === "SENDING" || state === "SUBSCRIBED" || state === "PENDING" || state === "TRANSACTIONAL";

/** Mailchimp names a member by the MD5 of the lower-case address. It is an identifier, not a protection. */
export const subscriberHash = (email: string) => createHash("md5").update(email.trim().toLowerCase(), "utf8").digest("hex");

/** Mailchimp keeps first and last name apart; EstateOS keeps one name. */
export function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  return { firstName: (parts[0] ?? "").slice(0, 100), lastName: parts.slice(1).join(" ").slice(0, 150) };
}

export const MAX_TAGS = 20;
const statusLabel = (status: string) => (leadStatusLabels as Record<string, string>)[status] ?? status;
export interface LeadFacts { statuses: string[]; sources: string[]; agents: string[] }
/** "Status: Qualified", "Source: Website", "Agent: Sara Khan", from the contact's leads that are not archived. */
export function contactTags(facts: LeadFacts): string[] {
  const tags = [...facts.statuses.map(status => `Status: ${statusLabel(status)}`), ...facts.sources.map(source => `Source: ${source.trim()}`), ...facts.agents.map(agent => `Agent: ${agent.trim()}`)];
  return [...new Set(tags.map(tag => tag.slice(0, 100)))].slice(0, MAX_TAGS);
}
export interface TagChange { name: string; status: "active" | "inactive" }
/** Adds what is new and removes only what EstateOS itself set before: tags made in Mailchimp stay. */
export function tagChanges(sent: readonly string[], wanted: readonly string[]): TagChange[] {
  return [...wanted.filter(tag => !sent.includes(tag)).map(name => ({ name, status: "active" as const })), ...sent.filter(tag => !wanted.includes(tag)).map(name => ({ name, status: "inactive" as const }))];
}

/** RECONNECT: the token no longer works. WAIT: try the whole company again later. RECORD: only this contact is refused. */
export type ProblemKind = "RECONNECT" | "WAIT" | "NOT_FOUND" | "RECORD";
export class MailchimpError extends Error {
  constructor(readonly kind: ProblemKind, readonly code: string, readonly detail: string | null = null) { super(code); this.name = "MailchimpError"; }
}
/** What Mailchimp's answer means. It may refuse heavy use with 403 and no JSON body, so only a JSON 403 is about access. */
export function mailchimpProblem(status: number, body: unknown): MailchimpError {
  const problem = typeof body === "object" && body !== null && "title" in body ? body as { title?: unknown; detail?: unknown; errors?: unknown } : null;
  const errors = Array.isArray(problem?.errors) ? problem.errors.flatMap(item => typeof item?.message === "string" ? [`${typeof item.field === "string" && item.field ? `${item.field}: ` : ""}${item.message}`] : []) : [];
  const detail = [typeof problem?.detail === "string" ? problem.detail : "", ...errors].filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 300) || null;
  const title = typeof problem?.title === "string" ? problem.title.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) : "";
  const code = title ? `${status}_${title}` : `HTTP_${status}`;
  if (status === 401 || (status === 403 && problem)) return new MailchimpError("RECONNECT", code, detail);
  if (status === 404) return new MailchimpError("NOT_FOUND", code, detail);
  if (status === 403 || status === 408 || status === 429 || status >= 500) return new MailchimpError("WAIT", code, detail);
  return new MailchimpError("RECORD", code, detail);
}

/** Why the connection needs attention, in plain words. */
export function connectionProblem(code: string | null): string | null {
  if (!code) return null;
  if (code === "AUDIENCE_GONE") return "The audience no longer exists in Mailchimp. Choose another one.";
  if (code === "TOKEN_UNREADABLE") return "The saved access to Mailchimp could not be read. Connect Mailchimp again.";
  if (/^40[13]/.test(code)) return "Mailchimp no longer accepts EstateOS's access. Connect Mailchimp again.";
  if (/429|HTTP_403/.test(code)) return "Mailchimp asked EstateOS to slow down. It tries again by itself.";
  return "Mailchimp did not answer properly. EstateOS tries again by itself.";
}

export interface MailchimpEvent { type: "unsubscribe" | "cleaned" | "upemail"; listId: string; email: string }
/** The event in a webhook body (form data, or JSON), or null for one EstateOS does not use. For "upemail" it is the old address. */
export function parseMailchimpEvent(body: string): MailchimpEvent | null {
  let type: unknown, data: Record<string, unknown>;
  if (body.trimStart().startsWith("{")) {
    try { const json = JSON.parse(body) as { type?: unknown; data?: Record<string, unknown> }; type = json.type; data = typeof json.data === "object" && json.data !== null ? json.data : {}; } catch { return null; }
  } else {
    const form = new URLSearchParams(body);
    type = form.get("type");
    data = { list_id: form.get("data[list_id]"), email: form.get("data[email]"), old_email: form.get("data[old_email]") };
  }
  if (type !== "unsubscribe" && type !== "cleaned" && type !== "upemail") return null;
  const email = type === "upemail" ? data.old_email : data.email;
  if (typeof data.list_id !== "string" || typeof email !== "string" || !email.includes("@") || email.length > 254) return null;
  return { type, listId: data.list_id, email: email.trim().toLowerCase() };
}

// ---------------------------------------------------------------- One contact

export interface DueContact {
  id: string; fullName: string; email: string | null; phone: string | null;
  /** Consent is recorded, for exactly the address the contact has now. */
  agreed: boolean; consentAt: string | null;
  sentEmail: string | null; state: string | null; stateAt: string | null; sentTags: string[]; checkedAt: string | null;
  changedAt: string; facts: LeadFacts;
}
export interface MemberRecord {
  contactId: string; email: string | null; state: MemberState | null; stateAt: string | null; tags: string[]; checkedAt: string; syncedAt: string | null;
  errorCode: string | null; errorDetail: string | null; nextAttemptAt: string | null;
}
export interface AudienceApi {
  /** Null when the audience does not hold the address. */
  member(email: string): Promise<{ status: unknown; lastChanged: string | null } | null>;
  /** Adds the person as subscribed if they are new; never changes the status of somebody already there. */
  put(email: string, fields: { firstName: string; lastName: string; phone: string | null }): Promise<{ status: unknown }>;
  /** `quiet`: do not start Mailchimp automations that react to tags. */
  setTags(email: string, changes: TagChange[], quiet: boolean): Promise<void>;
  /** The only status EstateOS ever sets. An address Mailchimp does not hold is fine. */
  unsubscribe(email: string): Promise<void>;
}
export interface MemberStore {
  save(record: MemberRecord): Promise<void>;
  /** The person unsubscribed at Mailchimp at this moment: ends consents recorded before it. */
  withdraw(email: string, at: string): Promise<void>;
  /** Another contact of the company agreed for this same address. */
  sharedByAnother(email: string, contactId: string): Promise<boolean>;
}
export type SyncResult = "SENT" | "UNSUBSCRIBED" | "KEPT_OUT" | "FAILED";

const RETRY_REFUSED_MS = 24 * 3_600_000;
const NEVER = "1970-01-01T00:00:00.000Z";
const later = (a: string | null, b: string | null) => Boolean(a && b && Date.parse(a) > Date.parse(b));

/**
 * Brings one contact in line with Mailchimp. The rules:
 * - Only a person with a recorded consent for their current address is sent.
 * - Somebody who unsubscribed, bounced, or was archived or deleted in Mailchimp is never added again by EstateOS. The
 *   one exception is a person whose removal EstateOS had noted and who agreed again after that.
 * - When the consent or the address no longer holds, the address sent before is unsubscribed.
 * A RECONNECT or WAIT problem is thrown: it concerns the whole company, and the contact stays due.
 */
export async function syncContact(row: DueContact, api: AudienceApi, store: MemberStore, now: () => number = Date.now): Promise<SyncResult> {
  const time = () => new Date(now()).toISOString();
  const record: MemberRecord = { contactId: row.id, email: row.sentEmail, state: row.state as MemberState | null, stateAt: row.stateAt, tags: row.sentTags, checkedAt: row.changedAt, syncedAt: null, errorCode: null, errorDetail: null, nextAttemptAt: null };
  const save = (changes: Partial<MemberRecord>) => { Object.assign(record, changes); return store.save({ ...record }); };
  const enter = (state: MemberState) => state === record.state ? {} : { state, stateAt: time() };
  try {
    if (row.sentEmail && (!row.agreed || row.sentEmail !== row.email)) {
      const stop = mayReceive(record.state) && !await store.sharedByAnother(row.sentEmail, row.id);
      if (stop) await api.unsubscribe(row.sentEmail);
      if (!row.agreed) {
        await save({ ...(mayReceive(record.state) ? enter("UNSUBSCRIBED") : {}), syncedAt: time() });
        return "UNSUBSCRIBED";
      }
      // A new address, with its own consent: start afresh with it.
      Object.assign(record, { email: null, state: null, stateAt: null, tags: [] });
    }
    if (!row.agreed || !row.email) return "KEPT_OUT";

    const email = row.email;
    const remote = await api.member(email);
    const seen = remote ? memberState(remote.status) : null;
    if (remote && !(seen === "SUBSCRIBED" || seen === "PENDING" || seen === "TRANSACTIONAL")) {
      if (seen === null) throw new MailchimpError("RECORD", "UNKNOWN_STATUS");
      if (seen === "UNSUBSCRIBED" && later(remote.lastChanged, row.consentAt)) await store.withdraw(email, remote.lastChanged!);
      await save({ email, ...enter(seen), syncedAt: time() });
      return "KEPT_OUT";
    }
    const agreedAgain = record.state === "REMOVED" && later(row.consentAt, record.stateAt);
    if (!remote && record.state !== null && record.state !== "SENDING" && !agreedAgain) {
      // It was there before: the person or an administrator removed it, or changed the address in Mailchimp.
      await save({ email, ...enter("REMOVED"), syncedAt: time() });
      return "KEPT_OUT";
    }
    // Noted before sending, so an interruption can never leave a person in Mailchimp that a later withdrawal would miss.
    if (!mayReceive(record.state)) await save({ email, ...enter("SENDING"), tags: remote ? record.tags : [], checkedAt: row.checkedAt ?? NEVER });
    const name = splitName(row.fullName);
    let answer: { status: unknown };
    try { answer = await api.put(email, { ...name, phone: row.phone }); }
    catch (error) {
      // An audience may accept only one phone format: the person matters more than the number.
      if (!(error instanceof MailchimpError) || error.kind !== "RECORD" || !row.phone || !/phone|merge/i.test(error.detail ?? "")) throw error;
      answer = await api.put(email, { ...name, phone: null });
    }
    await save({ email, ...enter(memberState(answer.status) ?? "SUBSCRIBED"), syncedAt: time(), checkedAt: row.checkedAt ?? NEVER });
    const wanted = contactTags(row.facts), changes = tagChanges(record.tags, wanted);
    if (changes.length) await api.setTags(email, changes, row.sentEmail !== email);
    await save({ tags: wanted, checkedAt: row.changedAt });
    return "SENT";
  } catch (error) {
    if (!(error instanceof MailchimpError) || (error.kind !== "RECORD" && error.kind !== "NOT_FOUND")) throw error;
    await save({ checkedAt: row.changedAt, errorCode: error.code, errorDetail: error.detail, nextAttemptAt: new Date(now() + RETRY_REFUSED_MS).toISOString() });
    return "FAILED";
  }
}
