# Website lead capture and analytics

Phase 4D adds a website form integration to the existing lead CRM. PostgreSQL through Firebase SQL Connect remains the only persistent data layer. No hosted schema migration, deployment, paid service provisioning, advertising API or AI integration was performed.

## Form setup

An active company OWNER or ADMIN can open **Settings → Website lead forms** (`/settings/lead-forms`), create or edit a form, configure fields, choose a branch/project scope when available, and set the consent text and HTTPS privacy-policy URL. New forms start as drafts. Copy the public URL or generated iframe snippet after activating a form. The public form is served from `/forms/{publicId}` and can be embedded on a site with the supplied snippet. The page does not expose company or CRM records. The public identifier is random and should be treated as a revocable URL capability; changing the form to Disabled immediately blocks lookup and submissions.

The current form field keys are full name, email, phone, message, property interest, preferred location, property type, transaction type, budget bounds and bedroom preference. Full name and at least one contact method are required by the saved form configuration. Consent is always required for an active form and the configured privacy-policy URL must be HTTPS. Uploads and logos are not included.

## Submission and security boundary

`GET` and `POST /api/public/lead-forms/{publicId}` are the public endpoints. The caller cannot select an organization, source, membership or role. The random public ID resolves the active stored form; its tenant, website source, policy notice and branch/project constraints are revalidated within the transactional submission. Responses contain only acceptance, duplicate status and the configured generic success message.

The server limits JSON bodies to 16 KiB, applies strict Zod validation against saved fields, requires the consent boolean, rejects a hidden honeypot and elapsed time under 900 ms, and enforces 30 requests per form per UTC minute with a database compare-and-set counter. Old rate buckets are pruned as new requests arrive. The limiter is per form and is a baseline; it is not a WAF, CAPTCHA, or globally coordinated anti-bot service. Add edge-level controls before high-traffic public release. Attribution values are untrusted: UTM fields are bounded and control characters removed; landing URLs are accepted only as HTTP(S), have credentials/query/hash removed, and are stored as attribution rather than trusted navigation.

The browser sends a random idempotency key. Only its SHA-256 digest is stored, uniquely scoped to form and organization. A committed retry is acknowledged without creating another lead. The `NO_ACCESS` SQL Connect operations deny client calls and are invoked only from server-only Firebase Admin code. Normal form-management and reporting operations use authenticated Firebase session and organization impersonation. There is no public connector route with general lead access.

A submission associates an exact normalized email/phone match only if exactly one company contact matches; ambiguous matches create a new contact rather than guessing. It creates a lead, links the trusted form source, stores consent/policy snapshots and sanitized attribution, applies the existing round-robin distribution rule when eligible, and records activity, audit, assignment history, and notifications in the same SQL Connect transaction. Multiple leads per contact are supported. If a form's company has no active default pipeline/stage, source inconsistency, or eligible selected agent/cursor becomes stale, the transaction fails without a partial lead.

**On the lead page.** The visitor's message is stored with the capture activity (`WEBSITE_LEAD_CAPTURED`), which is always the lead's first activity. The lead page shows it in a **Website enquiry** card under the customer information, with when and through which source it arrived, and every detail the form sent into the lead (name, email, phone, property interest, preferred location, property type, buy/rent/invest, budget, bedrooms; empty ones left out, `enquiryFields`). Those details are read from the lead as saved now: EstateOS keeps no separate copy of the submitted values, so team edits show there too. The message is read from the loaded timeline page or with one extra one-entry read (`oldestActivityPlace`, `leadEnquiryFrom` in `leads/presentation.ts`). In the timeline the entry reads "Website enquiry received · From the website form": the activity's technical actor is the form's creator, which is not shown as its author.

## Marketing consent

A form can show a second, optional box where the visitor agrees to marketing emails. It is separate from the form's consent notice, which only covers answering the enquiry. Hosted forms, embedded forms and landing pages all show it.

- **Off by default.** An owner or administrator turns it on per form in **Settings → Website lead forms → Marketing emails** and writes the wording (8 to 300 characters). The form must show the email address field.
- **For the visitor:** never ticked in advance and never required. Ticking it makes the email address needed; unticking it undoes that.
- **An unticked box changes nothing.** It is not stored, and it never withdraws an earlier consent.
- **What is stored:** the exact wording, the address, the form and the time, on the submission. The contact's consent gets the source `FORM` with the wording as its evidence, and the audit log gets an entry naming the form and the submission.
- **The wording must match.** The browser sends back the wording it showed. If the form's wording changed since then, the enquiry is accepted without a marketing consent.

**Rules for contacts EstateOS already knows.** Anyone can type another person's address into a form, so a tick has limits:

| The contact | A tick |
| --- | --- |
| Has no consent recorded | Gives consent |
| Agreed already for this address | Changes nothing; the first evidence stays |
| Agreed for an older address, and now has the address entered | Gives consent for the current address |
| Withdrew, or shares the address with a contact of the company that withdrew | Changes nothing |
| Has another address than the one entered (matched by phone) | Changes nothing |

- When a tick changed nothing, the contact's page says so. A member can ask the person and record the consent by hand.
- The visitor always gets the same answer, so a form never reveals whether a contact exists or withdrew.
- The company, contact and address come from the stored submission, never from the request.
- **How it runs:** the tick is saved in the same transaction as the lead. `ApplyFormMarketingConsents` applies it straight afterwards, and the worker applies any left over every minute.
- **Pending enquiries** keep the tick. It counts at the retry if the form still has the same wording, with the time of the retry.

**Limit:** the address is not confirmed by email, so a tick shows what was entered, not who entered it. EstateOS sends no confirmation email, and adds people to Mailchimp as subscribed.

## Shared ingestion and pending enquiries (Phase 6D)

Hosted forms (`/forms/{publicId}`) and landing pages (`/site/…`) use one ingestion function, `captureWebsiteSubmission` in `lead-capture/server/service.ts`. Landing pages add only the server-built page URL, the page's project or listing as the property interest, and a `WebsitePageEnquiry` link.

**Pending enquiries:** if the lead transaction fails after an enquiry was validated (for example the company has no active default pipeline), the validated enquiry is stored as a `PendingWebsiteEnquiry` instead of being lost.
- Owners and administrators see these on `/websites` and can retry or dismiss them.
- A retry reuses the original idempotency hash, so it can never create a second lead.
- The visitor sees an error only if that record also cannot be stored.

**Fix found during testing:** a form without a transaction-type field (the default configuration) used to send `null`, which overrode the column's `BUY` default and failed the whole transaction. The value is now omitted when not provided.

## Reports

Open `/workspace/reports` inside a selected company workspace. Filters include inclusive local calendar dates, timezone, day/week/month volume buckets, source, stage and agent. SQL receives a half-open UTC timestamp interval derived from the selected IANA timezone; date ranges are limited to 366 days. The default range is the most recent 30 local dates. Dashboard counts and charts use database aggregates.

Total leads, source/stage/agent counts and volume count non-archived leads created in the selected date interval and matching selected source/stage/agent filters. Won conversion is won-stage leads created in that interval divided by all visible non-archived leads created in that interval. Overdue follow-ups mean currently pending follow-ups with due time before now on visible non-archived leads; the count uses the same tenant/visibility and source/stage/agent filters but is not restricted by lead creation date. OWNER/ADMIN may view the company scope. MANAGER and AGENT are limited to their own assigned leads until the product has verified team/branch reporting scope; the UI labels this scope.

## Local validation and rollout

For local development, use the existing local SQL Connect emulator flow documented in `SQL_CONNECT.md`. Validate connector operations and regenerate SDKs with the repository's `sql:validate` and `sql:generate` scripts, then run the automated unit and emulator suites. Emulator seed/reset data is local-only. Do not point seed scripts or emulator tools at hosted customer data.

Before an approved hosted release, review the additive schema/operation migration, take and verify a database backup, review organization/tenant constraints and indexes, deploy the matching SQL Connect connector and application SDK together, then smoke-test draft, active, disabled, duplicate/retry, rate-limit, attribution, assignment, consent and report behavior with a dedicated test organization. Set the app's correct public origin and require a valid company HTTPS privacy URL. No migration or deployment is included in this phase.

## Current limits

- Rate protection is a database form/minute counter plus honeypot and minimum dwell time; there is no CAPTCHA, provider reputation scoring, email/phone verification, WAF policy, or global IP/device throttling.
- Rate counter cleanup is opportunistic on subsequent submissions; a quiet form can retain old buckets until traffic resumes.
- Public data is retained with CRM data according to the existing company retention policy; there is no self-service contact erasure/retention workflow in this phase.
- Duplicate detection is exact after normalization and does not merge contacts.
- Reports use existing lead/source/stage/membership/follow-up data. There are no external ad attribution APIs, property listing analytics, AI insights or team hierarchy access.
- Iframe embedding is same-origin with EstateOS-hosted form delivery; custom domains, cross-origin customization/CSP allowlists, custom CSS and third-party script SDK are not included.
- Consent text and privacy-policy URL are snapshotted as evidence; legal sufficiency and organization privacy compliance remain the agency's responsibility.
