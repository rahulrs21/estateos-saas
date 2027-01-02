# Integrations plan (Phase 8)

Connecting outside apps to EstateOS: Zapier, then Mailchimp and Gupshup WhatsApp. AI assistants through MCP are described here but parked.

**Status:** 8A, 8B and 8C are built, tested locally and live on staging (`d1faebb`, 2026-12-26). The main Zapier steps passed with a live Zapier account on staging the same day; [8C](#8c-zapier) lists what is and is not tested live. 8D (marketing consent, also on website forms, and Mailchimp) is live on staging (`7fe71d7`, 2026-12-28). Mailchimp cannot be connected until the EstateOS app is registered there, and it is **not tested with a live Mailchimp account**. 8E (Gupshup WhatsApp) is on staging (`9edbdf9`, 2026-12-28) and **not tested with a live Gupshup account**. How it works: [PUBLIC_API.md](PUBLIC_API.md) and the [Zapier app](../integrations/zapier/README.md).

Plan written 2026-12-26. Provider facts were read from official documentation on that date ([sources](#sources)). Anything the documentation did not state is marked **to confirm**.

## What we build on

| Need | Already in EstateOS |
| --- | --- |
| Events to send out | The `AutomationEvent` outbox, written in the same transaction as each CRM change ([AUTOMATION_ENGINE.md](AUTOMATION_ENGINE.md)) |
| Background work | One worker tick a minute, with leases and retries (`src/modules/automations/server/http.ts`) |
| Encrypted credentials | AES-256-GCM vault, each value bound to its company and record (`src/modules/inbox/vault.ts`) |
| OAuth connections | Sealed single-use state, membership checked again on return (`src/modules/lead-ads/server/connect.ts`) |
| Acting as a member without a browser | `executorContext()`: re-reads the membership every time, so a suspended member stops working |
| WhatsApp providers | The channel adapter interface (`src/modules/inbox/adapters/types.ts`) |
| Read-only AI tools | Eight tools with role checks and privacy presenters ([AI_TOOLS.md](AI_TOOLS.md)) |
| Rate limits, audit log | `src/lib/rate-limit`, `AuditLog` |

**Two limits found in the review**

- **The `example` connector is almost full:** 698,632 bytes, against our guard of 720,000 and the hosted limit of 800 KB. All integration operations go in a third connector, `integrations`. It must be deployed before the app.
- **Provider connections are spread over several screens** (Inbox settings, Meta Lead Ads, Campaigns, Communications, Property portals). The new screen links to them and shows their status. It does not copy them.

## Order

| Phase | What ships | Needs an outside account? |
| --- | --- | --- |
| **8A** Foundation | Settings → Integrations, API keys, the third connector | No |
| **8B** Public API and webhooks | API v1, signed outgoing webhooks | No |
| **8C** Zapier | A private Zapier app on top of 8B | Zapier (free to build) |
| **8D** Mailchimp | OAuth, contact sync, tags, unsubscribes | Mailchimp (free plan works) |
| **8E** Gupshup WhatsApp | A second WhatsApp provider | Gupshup account with a wallet and a spare number |
| **Later** MCP | Parked on 2026-12-26, see [MCP](#later-mcp-parked) | |

**Why this order:** 8C is built on 8B. 8B also works with Make, n8n and an agency's own scripts. Gupshup comes later because WhatsApp already works through Meta, and its account setup takes the longest.

## 8A: foundation

**Screen.** Settings → Integrations lists every app in three groups: connected, available, and planned. A planned app says so and has no Connect button. Each connected app shows its status, last activity, last error in plain words, and who connected it.

**Who.** OWNER and ADMIN only, checked on the server and again in each database operation. MANAGER and AGENT do not see the page.

**API keys**

- 256 bits of randomness, shown once. Only a SHA-256 hash and a short prefix are stored.
- Each key has a name, scopes, an optional expiry, last-used time, and can be revoked at once.
- A key belongs to one company. The company is always taken from the key, never from the request.
- A key acts as the member who created it. If that person is suspended, or is no longer an OWNER or ADMIN, the key stops working.
- At most 20 active keys per company.

| Scope | Allows |
| --- | --- |
| `leads:read` | Read leads, with contact details |
| `leads:write` | Create leads, add notes |
| `contacts:read` | Read contacts |
| `inventory:read` | Read properties and listings |
| `deals:read` | Read deals, without commission (added in [9 D4.2](DEALS_PLAN.md#d42-as-built)) |
| `webhooks:manage` | Create and remove webhook subscriptions (Zapier needs it) |

**Audit.** Creating and revoking keys, connecting and disconnecting apps, and webhook changes are written to `AuditLog`. Secrets never are.

## 8B: public API and webhooks

**API v1** under `/api/v1`, with `Authorization: Bearer eos_…`:

| Endpoint | Scope |
| --- | --- |
| `GET /me` | any valid key |
| `GET /leads`, `GET /leads/{id}` | `leads:read` |
| `POST /leads` | `leads:write` |
| `POST /leads/{id}/notes` | `leads:write` |
| `GET /contacts`, `GET /listings` | `contacts:read`, `inventory:read` |
| `POST /webhooks`, `DELETE /webhooks/{id}`, `GET /webhooks/samples/{event}` | `webhooks:manage` |

- Cursor paging, one error format, and rate limits per key, per company and per IP address.
- `POST /leads` accepts an `Idempotency-Key`, so a retry never creates a second lead.
- New leads follow the same rules as website leads: contact matching, round-robin assignment and workflows.
- Keys work only on `/api/v1`, never on the app's own endpoints. Browser sessions do not work on `/api/v1`.

**Added in 9 D4.2 (on staging since 2026-12-31):** `GET /deals`, `GET /deals/{id}` and five deal events, with Zapier app 1.1.0.

**Events offered first:** `lead.created`, `lead.status_changed`, `lead.assigned`, `lead.unassigned`, `contact.created`, `viewing.scheduled`, `viewing.completed`, `listing.created`, `listing.status_changed`, `website_form.submitted`. Events produced only while a workflow is scanning (`lead.followup_due`, `task.overdue`) are not offered, because they would be missing for companies without such a workflow. Inbox and call events wait until we decide what content may leave EstateOS.

**Delivery**

- Each tick copies new outbox events into a delivery queue, one row per endpoint and event (unique). This is separate from the workflow engine, so a webhook problem never delays a workflow.
- Retries after 1, 5, 30 minutes, 2, 6 and 24 hours. After that the delivery is marked failed and can be sent again by hand.
- An endpoint that answers 410, or keeps failing for 3 days, is switched off and the screen says why.
- Header `EstateOS-Signature: t=<time>,v1=<HMAC-SHA256 of "time.body">`, with a secret per endpoint, shown once and stored encrypted.
- The worker runs every minute, so an event normally leaves within about a minute.

**As built:** `POST /webhooks` also needs the permission that reads the event's record, so a key cannot receive data it may not read. Rate limits are per key and per company; only refused keys are counted per IP address, because Zapier calls for all its customers from shared addresses.

**Protection against misuse of webhook addresses (SSRF):** https on port 443 only, no user name in the address, every resolved IP must be public, the request goes to the IP that was checked, no redirects, 10-second limit, response body ignored.

## 8C: Zapier

**What Zapier's documentation says**

- Building and publishing are free. Agencies pay for their own Zapier plan.
- Every integration starts **private**: up to 100 people invited by email, or a share link without a limit. Access through a link cannot be taken back.
- Calls by all users of a private app count against the owner's plan: 100 per 60 seconds on Free and Professional.
- A **public** listing requires that:
  - EstateOS is fully launched, not beta or invite-only;
  - production https addresses are used;
  - API documentation is published;
  - an admin uses an email address on EstateOS's own domain;
  - Zapier gets a test account that does not expire;
  - every trigger and action has run successfully in a live Zap.
- Zapier says it answers within a week. The app is then in beta for 90 days.
- Triggers use REST hooks: subscribe, unsubscribe, and a sample list (required for public apps).

**What we build:** a Zapier CLI app in `integrations/zapier`, with API key sign-in.

| Triggers | Actions | Searches |
| --- | --- | --- |
| New lead, lead status changed, lead assigned, new contact, viewing scheduled or completed, listing status changed | Create lead, add a note to a lead | Find a lead by email or phone |

**As built:** the actions above, plus "find or create lead". Create lead has an optional **Unique ID** field, which stops a repeated Zap from adding the same lead twice.

- **Tested with a live Zapier account on 2026-12-26 (version 1.0.0, staging):** connecting with a key, New Lead (a real event from a published Zap, and its webhook added and removed with the Zap), Create Lead (also repeated with the same Unique ID), Find Lead and Add Note to Lead.
- **Not tested live yet:** Lead Status Changed, Lead Assigned, New Contact, Viewing Scheduled, Viewing Completed, Listing Status Changed, and Find or Create Lead. They are tested on a computer against the real EstateOS API code.

**How "Connected" is decided:** Zapier shows as connected when a Zap has an active webhook, or when a working key with "Zapier" in its name has been used. EstateOS cannot see which app holds a key, so the name is what tells them apart.

Staging is not a public launch, so the public listing waits for production.

**Only you can do:** create the Zapier account, sign in to its command-line tool, and invite testers.

## 8D: Mailchimp

**Status:** on staging since 2026-12-28, tested on a computer against a fake Mailchimp. **Not yet tested with a live account**; the screen says so.

### Marketing consent

An enquiry, or having an email address, is not permission to send marketing. Consent is recorded per contact: by a member on the contact's page, or by the person ticking the optional box on a website form ([rules](LEAD_CAPTURE.md#marketing-consent)).

- **What is stored:** agreed or withdrawn, when, by whom, how the person agreed (required), and the exact address it covers. Every change is in the audit log.
- **Unknown stays unknown:** existing contacts, website enquiries without that tick, lead ads, the API and Zapier never set a consent.
- **One address only:** when a contact's email address changes, the old consent does not cover the new address.
- **Withdrawing** covers every contact of the company with that address, because it is the person who asked.
- **Who:** OWNER and ADMIN change it, like other contact details. Anyone who may open the contact sees it.

### Connection

- **Settings → Integrations → Mailchimp**, OWNER and ADMIN only: sign in with OAuth, choose one audience, see counts and refused contacts, sync now, change audience, disconnect.
- The return from Mailchimp is trusted only through a sealed, single-use, 10-minute cookie bound to the member and company. The token is encrypted and never shown.
- Tokens do not expire, and Mailchimp describes no way to revoke one from our side. Disconnecting deletes our copy and the webhook, and says how to end the access inside Mailchimp.

### Sync

One way, EstateOS to the chosen audience, by the worker every minute. Only contacts whose details, consent or leads changed are sent.

- **Sent:** email address, first and last name, phone number, and tags such as "Status: Qualified", "Source: Website" and "Agent: Sara". Tags made in Mailchimp are never touched.
- **`status_if_new` only:** a new person is added as subscribed. The only status EstateOS ever sets on somebody already there is "unsubscribed", after a consent is withdrawn or an address changes.
- **Never added again:** people who unsubscribed, bounced, or were archived or deleted in Mailchimp. A person deleted there is added again only if they agree again afterwards.
- **Automations:** a contact's first tags do not start Mailchimp automations. Later tag changes do.
- **Refused contacts** (for example an address that looks fake) are listed with Mailchimp's reason and tried again after a day, or when the contact changes.
- **Stops and tells the administrators** when Mailchimp refuses the access or the audience was deleted.
- **Limits:** at most 3 calls at once per company, of the 10 Mailchimp allows. The batch endpoint is not needed at this size.

### Unsubscribes

- Mailchimp calls an unguessable address for each unsubscribe, bounce and address change. Each message must carry a valid `X-Mailchimp-Signature`, at most five minutes old. The signing secret arrives once, when the webhook is created, and is encrypted.
- An unsubscribe ends the consents recorded before it.
- Once a day EstateOS also reads the audience's unsubscribes, in case a message was missed. Without a webhook it does so every hour.

### To confirm with a live account

- **API address:** the guides show `https://api.mailchimp.com` for everybody, but the API still answers "wrong datacenter". EstateOS asks `login.mailchimp.com/oauth2/metadata` which part holds the account. That address answers, but the current guides no longer describe it.
- **`state`:** the OAuth guide does not mention that it is sent back. EstateOS requires it.
- **Webhook check:** which kind of request Mailchimp uses to check the address. EstateOS answers GET and HEAD.
- **Webhook body:** the guide says form data, the help page also JSON. Both are read.

**Cost:** the free plan allows 250 contacts and 500 emails a month. Paid plans start at $13 a month, paid by the agency.

### Setting it up

**Only you can do steps 1 and 2.** One registration serves every company that uses EstateOS.

1. In Mailchimp, open **Profile → Extras → Registered apps** and register an app. Redirect URI: `https://<the EstateOS address>/api/integrations/mailchimp/callback`. For a local test use `http://127.0.0.1:<port>`, not `localhost`.
2. Store the client secret: `firebase apphosting:secrets:set MAILCHIMP_CLIENT_SECRET --project staging`.
3. Add `MAILCHIMP_CLIENT_ID` (not secret) and the reference to `MAILCHIMP_CLIENT_SECRET` to `apphosting.staging.yaml`. **Not before step 2:** a rollout fails while a named secret does not exist.

Until then the screen says Mailchimp is not set up on this server. Marketing consent works without it.

## 8E: Gupshup WhatsApp

**Built 2026-12-28 for an ordinary (self-serve) Gupshup account. Tested only against a local stand-in, not with a live Gupshup account.** How it works: [CHANNEL_ADAPTERS.md](CHANNEL_ADAPTERS.md#gupshup).

### Why an ordinary account, not the partner route

This plan first recommended the partner route, for its stronger webhook proof. Gupshup's documentation, read on 2026-12-28, changed that:

- **Partner access tokens no longer suit a server.** The call that fetched an app's token now answers 403, and its replacement (the Universal Token) lasts at most 60 days. Somebody would have to renew it by hand.
- **Partner access needs Gupshup's approval.** An ordinary account can be opened today.
- **An ordinary app's API key** is long-lived and opens that one app only.

**The price is weaker proof.** Gupshup documents no signature or secret header for ordinary accounts, so EstateOS relies on a secret webhook address ([how](INBOX_SECURITY.md#gupshup-webhooks)). The setup screen says so. If Gupshup adds a signature, or the owner becomes a partner, it can be added to the adapter.

### What it does

- **Setup:** Inbox settings → **Connect Gupshup**. An owner or administrator enters the app name, App ID, number and App API Key.
- **Check connection:** Gupshup must accept the key for that App ID. On staging and production EstateOS then adds its webhook address in Gupshup. Locally it never does.
- **Receiving:** text, files, locations, contacts and button answers, plus delivery receipts.
- **Sending:** text, and approved text templates. Approval, opt-outs, test numbers, the daily template limit and the OWNER's switch for real customers are the same as for Meta.

### Limits of the first version

- **Files cannot be sent.** Gupshup needs a public link to each file, and EstateOS keeps files private.
- **Templates:** only text ones, whose blanks are numbered 1, 2, 3 in the order they appear, with no blank in the header or a link button.
- **The number is not confirmed.** Gupshup accepts the key and App ID, but does not say which number or app name belongs to them. A wrong app name shows up as refused webhooks (403).

### Only you can do

1. Open a Gupshup account and create an app (at least six letters or numbers, no spaces).
2. Take the app live. This uses Meta's sign-up and needs a **number that is not already on WhatsApp**. Do not use the live Meta number.
3. Add at least $10 to the Gupshup wallet.
4. In EstateOS, enter the four values and select **Check connection**.

### Still to try with a live account

Check connection and the automatic webhook; receiving text and a file; sending text and a template; receipts; how Gupshup repeats a webhook that failed.

## Later: MCP (parked)

The owner chose on 2026-12-26 not to do this now. Nothing for it is built. The design is kept for when it is wanted.

### A. EstateOS as an MCP server

**What it is:** an agency adds EstateOS to Claude (or another assistant) and asks, for example, "which leads have an overdue follow-up?".

- One address, `/api/mcp`, over Streamable HTTP. Plain JSON answers are allowed, so no long-lived connection is needed.
- **Versions:** the newest spec we found is 2026-07-28, which removes sessions and the `initialize` step. Claude's documentation lists authorization specs up to 2025-11-25. We support both.
- **Tools:** the eight existing read-only Copilot tools, with their role checks and privacy rules. No customer phone numbers, email addresses or notes. Nothing can be changed.
- **Sign-in, step 1:** an EstateOS API key with a new `mcp:read` scope. Claude's custom connectors accept a key sent as `Authorization: Bearer`. On Claude Team and Enterprise all members would share that key, so its creator's view applies to everyone.
- **Sign-in, step 2:** OAuth, so each person sees only what their own role allows. This is required for Claude's public directory. It needs an authorization server with PKCE, client ID metadata documents, resource-bound tokens and refresh token rotation. It is a phase of its own.

**Security:** tokens only in headers, never in the address; `Origin` is checked; each call is audited and rate-limited; tokens issued for other services are refused.

**Cost:** none from EstateOS. The assistant's usage is paid by the person using it.

### B. EstateOS's Copilot connecting to outside MCP servers

**What it is:** the reverse of A. A member asks EstateOS's own Copilot, and it uses another app, such as a calendar, a drive or a project tool.

**It is riskier than A:**

- Text returned by an outside server can contain hidden instructions to the AI.
- CRM data can leave the company through a tool's inputs.
- Some tools change things in the other app.

**Rules:** a list of approved servers (no free-text addresses at first); an OWNER or ADMIN enables each one; each member signs in with their own account; tokens are encrypted; read-only tools first; every change needs the member's confirmation showing exactly what will be sent; outside text is always treated as untrusted data; limits on calls and size; an audit record for each call.

It uses more of our Anthropic allowance, because outside tools add text to each question.

**Order when it is picked up:** A first (read-only, reuses the Copilot's tools), then B.

## Tests for every phase

- **Permissions:** each role, a suspended creator, revoked and expired keys, missing scopes.
- **Isolation:** two companies, with each other's IDs, keys and webhooks.
- **Signatures:** correct, wrong, old, and altered by one byte.
- **Business rules:** duplicates, retries, consent, opt-outs.
- **Outside services:** tested against local fakes. The screen and the documents say "not yet tested with a live account" until that has been done.

## Costs

| Item | Cost |
| --- | --- |
| 8A, 8B | No new paid service. A little more database and worker use |
| Zapier | Free to build; agencies pay for their own plan |
| Mailchimp | Free to 250 contacts, then from $13 a month, paid by the agency |
| Gupshup | $0.001 per message plus Meta's charges; $10 minimum top-up |

## Decisions

| Decision | Recommendation | Status |
| --- | --- | --- |
| MCP | EstateOS as a server first, then the Copilot as a client | **Later** (2026-12-26) |
| First integration | Zapier, through the public API | **Agreed** (2026-12-26) |
| Gupshup self-serve or partner | Self-serve; the plan first said partner ([why it changed](#why-an-ordinary-account-not-the-partner-route)) | Built 2026-12-28 |
| Marketing consent field | Add it; sync only with consent | **Agreed** (2026-12-26), built in 8D |

## Release steps (each needs approval)

1. Deploy the schema and the `integrations` connector to staging. Additive only: staging has no database backups.
2. Push `main`, which starts the staging rollout.
3. Check the screen, then create and revoke a test key.

No new server secret is needed for 8A to 8C: the existing encryption key protects webhook secrets. 8E needs none either: each company's API key is stored encrypted. 8D needs `MAILCHIMP_CLIENT_ID` and `MAILCHIMP_CLIENT_SECRET` ([setting it up](#setting-it-up)).

## Sources

- Zapier: [private and public integrations](https://docs.zapier.com/integrations/quickstart/private-vs-public-integrations), [publishing requirements](https://docs.zapier.com/integrations/publish/integration-publishing-requirements), [public listing](https://docs.zapier.com/platform/publish/public-integration), [REST hooks](https://docs.zapier.com/platform/build/cli-hook-trigger), [API keys](https://docs.zapier.com/platform/build/apikeyauth)
- Gupshup: [webhooks](https://docs.gupshup.io/docs/what-is-a-webhook), [message events](https://docs.gupshup.io/docs/message-events), [templates](https://docs.gupshup.io/docs/template-messages), [sending text](https://docs.gupshup.io/reference/session-text-message), [listing templates](https://docs.gupshup.io/reference/get-all-templates-for-an-app), [adding a webhook](https://docs.gupshup.io/reference/addsubscriptionforapp), [files](https://docs.gupshup.io/docs/media), [error codes](https://docs.gupshup.io/docs/error-and-status-messages), [getting started](https://docs.gupshup.io/docs/onboarding-guide), [partner tokens](https://partner-docs.gupshup.io/docs/partner-authentication-guide-universal-tokens-ut-overview), [partner app token](https://partner-docs.gupshup.io/reference/get_partner-app-appid-token), [partner subscriptions](https://partner-docs.gupshup.io/reference/setsubscription-api-v3), [pricing](https://www.gupshup.ai/channels/self-serve/whatsapp/pricing)
- Mailchimp: [OAuth](https://mailchimp.com/developer/marketing/api-concepts/authentication/oauth-2), [webhooks](https://mailchimp.com/developer/marketing/guides/sync-audience-data-webhooks/), [add or update a member](https://mailchimp.com/developer/marketing/api/list-members/add-or-update-list-member/), [webhook signatures](https://mailchimp.com/developer/marketing/api/lists/webhooks/create-webhook.md), [errors](https://mailchimp.com/developer/marketing/docs/errors/), [pricing](https://mailchimp.com/pricing/marketing/)
- MCP: [authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http), [changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- Claude: [connector sign-in](https://claude.com/docs/connectors/building/authentication), [building](https://claude.com/docs/connectors/building), [submission](https://claude.com/docs/connectors/building/submission), [custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
