# Public API and webhooks

How other systems read from and write to EstateOS: API keys, API version 1, and signed webhooks. The Zapier app uses the same API ([integrations/zapier](../integrations/zapier/README.md)).

**Status:** built and tested locally, and live on staging (2026-12-26).

## API keys

An owner or administrator creates a key in **Settings → Integrations → New key**.

- The key is shown once. EstateOS stores only its SHA-256 hash and first 12 characters.
- It belongs to one company and acts as the person who created it. If that person is suspended, or is no longer an owner or administrator, the key stops working.
- It has a name, permissions, and an optional expiry of 30 days, 90 days or 1 year. A company can have 20 keys that are not revoked.
- Revoking a key stops it at once and switches off the webhooks made with it.

| Permission | Allows |
| --- | --- |
| `leads:read` | Read leads. Receive lead and viewing events |
| `leads:write` | Add leads, and notes on leads |
| `contacts:read` | Read contacts. Receive contact events |
| `inventory:read` | Read listings. Receive listing events |
| `deals:read` | Read deals. Receive deal events |
| `webhooks:manage` | Create and remove webhook subscriptions |

## Requests

Send the key in a header. A key works only under `/api/v1`, and a browser session does not work there.

```bash
curl https://YOUR-ESTATEOS-ADDRESS/api/v1/me -H "Authorization: Bearer eos_..."
```

| Endpoint | Permission | Notes |
| --- | --- | --- |
| `GET /api/v1/me` | any | The company and the key's permissions |
| `GET /api/v1/leads` | `leads:read` | Filters: `email`, `phone`, `status` |
| `GET /api/v1/leads/{id}` | `leads:read` | |
| `POST /api/v1/leads` | `leads:write` | See [adding a lead](#adding-a-lead) |
| `POST /api/v1/leads/{id}/notes` | `leads:write` | Body: `{"note": "..."}` |
| `GET /api/v1/contacts` | `contacts:read` | Filters: `email`, `phone` |
| `GET /api/v1/listings` | `inventory:read` | Filter: `status` |
| `GET /api/v1/deals` | `deals:read` | Filters: `status` (`OPEN`, `WON`, `LOST`), `type` (`OFF_PLAN_SALE`, `READY_SALE`, `RENTAL`) |
| `GET /api/v1/deals/{id}` | `deals:read` | |
| `POST /api/v1/webhooks` | `webhooks:manage` and the event's own | Body: `{"url", "event", "name"}` |
| `DELETE /api/v1/webhooks/{id}` | `webhooks:manage` | Only webhooks made with the same key |
| `GET /api/v1/webhooks/samples/{event}` | `webhooks:manage` and the event's own | Up to 3 messages from the newest records |

- **Answers:** `{"data": ...}`. Lists also have `nextCursor`; send it back as `cursor` for the next page, until it is `null`. `limit` is 1 to 100 (25 if left out). Newest first; archived leads and listings are left out.
- **Errors:** `{"error": {"code": "...", "message": "..."}}` with status 400, 401, 403, 404, 409, 429 or 5xx.
- **Limits:** 120 requests a minute per key, 300 per company. After a 429, wait for the seconds in `Retry-After`.
- **Phone filters** need the country code. In an address, write `+` as `%2B`.

### Adding a lead

`fullName` and at least one of `email` and `phone` are required.

```json
{
  "fullName": "Example Buyer",
  "email": "buyer@example.com",
  "phone": "+971500000000",
  "source": "Website form",
  "note": "Prefers mornings",
  "transactionType": "BUY",
  "propertyType": "Apartment",
  "propertyInterest": "Two-bedroom with a sea view",
  "preferredLocation": "Dubai Marina",
  "bedrooms": "2",
  "budgetMin": 1500000,
  "budgetMax": 2200000,
  "utmSource": "google",
  "utmCampaign": "Marina launch"
}
```

- `utmMedium`, `utmContent` and `utmTerm` are also accepted. Budgets are in AED. An unknown field is refused, so a typing mistake is noticed.
- The lead follows the same path as a website lead: it is linked to a matching contact, assigned by the company's distribution rules, and starts workflows.
- It appears under the lead source **Connected apps (API)**. The `source` you send is shown as the lead's source and in its history. Without one, the key's name is shown.
- A caller cannot choose the company, agent or status.
- A key without `leads:read` gets back only the new lead's `id` and `url`.

**Avoiding duplicates:** send an `Idempotency-Key` header (up to 200 characters, no spaces), such as the form response's ID. For 2 days, the same key with the same lead returns the first lead, with the header `Idempotent-Replayed: true`. The same key with a different lead is refused (409).

## Records

- **Lead:** `id`, `fullName`, `email`, `phone`, `status`, `priority`, `transactionType`, `propertyType`, `propertyInterest`, `preferredLocation`, `bedrooms`, `budgetMin`, `budgetMax`, `currency`, `source`, `channel`, `campaign`, `branch`, `agent`, `contactId`, `archived`, `url`, `createdAt`, `updatedAt`
- **Contact:** `id`, `fullName`, `email`, `phone`, `alternatePhone`, `preferredLanguage`, `url`, `createdAt`, `updatedAt`
- **Listing:** `id`, `reference`, `title`, `description`, `purpose`, `marketType`, `status`, `price`, `currency`, `rentalPeriod`, `permitNumber`, `property`, `agent`, `archived`, `url`, `createdAt`, `updatedAt`
- **Viewing** (webhooks only): `id`, `status`, `scheduledAt`, `customerConfirmation`, `outcome`, `lead`, `property`, `agent`, `createdAt`

Unknown values are `null`. Times are in UTC. Never sent: internal notes, nationality, unit numbers, exact addresses, and owner or mandate details.

**Deals** can be read but not created or changed. A deal holds its reference, type, status, stage, price (a yearly rent for `RENTAL`), expected completion, the client's name and lead ID, the property, the responsible agent and, if it fell through, why. Never sent: commission, documents, notes, the deposit, the other people on the deal, and the client's phone and email (read the lead for those). A key made before `deals:read` existed does not have it: create a new key.

## Webhooks

EstateOS sends a `POST` to your address when one of these happens:

`lead.created`, `lead.status_changed`, `lead.assigned`, `lead.unassigned`, `website_form.submitted`, `contact.created`, `viewing.scheduled`, `viewing.completed`, `listing.created`, `listing.status_changed`, `deal.created`, `deal.stage_changed`, `deal.won`, `deal.lost`, `deal.reopened`

Add an address in **Settings → Integrations → Add webhook**, or with `POST /api/v1/webhooks`. A company can have 50 addresses that are on.

```json
{
  "id": "the event's ID, the same for every retry",
  "type": "lead.status_changed",
  "createdAt": "2026-12-26T08:00:00Z",
  "change": { "previousStatus": "NEW", "status": "CONTACTED" },
  "data": { "lead": { } }
}
```

`data` holds the record as it is **when the message is sent**. `change` is `null` for events that are not a status change. For a deal it also has `previousStage` and `stage`. One change of a deal sends one event: a deal that is won sends `deal.won`, not also `deal.stage_changed`. The headers `EstateOS-Event` and `EstateOS-Delivery` repeat the event's name and give the delivery's ID.

### Checking the signature

Each address has its own secret (`whsec_...`), shown once. Check every message before using it:

```js
const { createHmac, timingSafeEqual } = require("node:crypto");

// rawBody: the body exactly as received, before JSON.parse.
function isFromEstateOS(rawBody, header, secret) {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? "");
  if (!match || Math.abs(Date.now() / 1000 - Number(match[1])) > 300) return false; // older than 5 minutes
  const expected = createHmac("sha256", secret).update(`${match[1]}.${rawBody}`).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], "hex"));
}
```

The header is `EstateOS-Signature`.

### Delivery

- An event normally leaves within about a minute, because the worker runs once a minute.
- Any 2xx answer within 10 seconds counts as received. The answer's text is ignored and redirects are not followed.
- **Retries:** after 1, 5 and 30 minutes, then 2, 6 and 24 hours. After the seventh attempt the delivery has failed. It can be sent again from its delivery list.
- **Order and repeats:** messages can arrive out of order, or twice. Use `id` to ignore a repeat.
- **Switching off:** an address that answers 410, or fails for 3 days, is switched off, and owners and administrators are notified. Switching it back on sends new events only.
- Delivery history is kept for 30 days.

### Addresses

Only `https://` on the normal port, with a domain name. Every network address behind the name must be public, and EstateOS connects only to the address it checked, so a webhook cannot reach private systems.

## For developers

| Part | Where |
| --- | --- |
| Rules, signatures, record shapes | `src/modules/integrations/*.ts` (no I/O) |
| API, settings, delivery | `src/modules/integrations/server/` |
| Database operations | `dataconnect/connector-integrations/` (all `NO_ACCESS`) |
| Tests | `npm run test:integrations`, `npm run test:dataconnect`, `npm run test:integrations:e2e` |

- **Environment:** webhooks need `INBOX_TOKEN_ENCRYPTION_KEY`, which the inbox already uses, and `AUTOMATION_WORKER_SECRET` with the scheduler. There is no new variable.
- **Adding a field to a record:** change the query, the presenter, this page, and the Zapier sample. A test compares the last two with the API.
