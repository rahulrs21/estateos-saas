import "server-only";

import { isAdministrator } from "@/modules/communications/server/data";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { apiIdSchema, marketingConsentSchema } from "../validation";
import { asServer, sdk, type Context } from "./data";

/* A contact's consent to marketing email (docs/INTEGRATIONS_PLAN.md#8d-mailchimp). */

export interface MarketingView {
  email: string | null; consent: "GIVEN" | "WITHDRAWN" | null; at: string | null;
  /** The address the consent was recorded for; it covers no other. */
  consentEmail: string | null; source: "MEMBER" | "FORM" | "MAILCHIMP" | null; note: string | null; by: string | null;
  /** The last time the marketing box was ticked on a website form for the current address. */
  formTick: { at: string; form: string } | null;
  /** What Mailchimp holds for the current address; null while Mailchimp is not connected. */
  mailchimp: { audience: string | null; state: string | null; problem: string | null } | null;
}

/** Call only after the member was allowed to open the contact (getContactPageData). */
export async function contactMarketing(organizationId: string, contactId: string): Promise<MarketingView | null> {
  const { contact, member, connection, formTicks } = await asServer("ContactMarketing", dc => sdk.contactMarketing(dc, { organizationId, contactId }));
  if (!contact) return null;
  const email = contact.normalizedEmail ?? null;
  const current = member && member.email === email ? member : null;
  const tick = formTicks.find(row => row.marketingEmail === email && !row.marketingPendingSince);
  return {
    email, consent: contact.marketingConsent ?? null, at: contact.marketingConsentAt ?? null, consentEmail: contact.marketingConsentEmail ?? null, source: contact.marketingConsentSource as MarketingView["source"] ?? null,
    note: contact.marketingConsentNote ?? null, by: contact.marketingConsentBy?.displayName ?? null, formTick: tick ? { at: tick.submittedAt, form: tick.form.name } : null,
    mailchimp: connection?.audienceName ? { audience: connection.audienceName, state: current?.state ?? null, problem: current?.errorCode ? current.errorDetail ?? "Mailchimp refused this contact." : null } : null,
  };
}

/**
 * Records the consent of website visitors who ticked the marketing box (docs/LEAD_CAPTURE.md#marketing-consent). The rules
 * are in the one statement: called after an enquiry with a tick, and every minute by the worker for any left over.
 */
export async function applyFormMarketingConsents() {
  await asServer("ApplyFormMarketingConsents", dc => sdk.applyFormMarketingConsents(dc, { limit: 200 }));
}

export async function setMarketingConsent(context: Context, contactId: string, body: unknown) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only company owners and administrators can change a contact’s marketing consent.");
  const id = apiIdSchema.safeParse(contactId), input = marketingConsentSchema.safeParse(body);
  if (!id.success) throw new WorkspaceError("NOT_FOUND", 404, "This contact is unavailable.");
  if (!input.success) throw new WorkspaceError("VALIDATION_ERROR", 400, input.error.issues[0].message);
  await asServer("SetContactMarketingConsent", dc => sdk.setContactMarketingConsent(dc, {
    organizationId: context.organizationId, contactId: id.data, actorUid: context.request.user.uid, given: input.data.given, email: input.data.email, note: input.data.note || null,
  }));
  return { saved: true };
}
