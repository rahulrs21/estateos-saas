# Communication hub (Phase 6F)

Calls with customers, recorded against leads and contacts, with the rules that apply to them. Compliance rules are in [CALL_PRIVACY_COMPLIANCE.md](CALL_PRIVACY_COMPLIANCE.md).

## Status

| Sub-phase | Scope | Status |
| --- | --- | --- |
| 6F.1 | Call records, manual call logging, the lead and contact call panel, settings and the do-not-call list (API) | Implemented and tested on emulators |
| 6F.2 | Hub pages, provider connections and lines, signed webhooks, gated live dialling | Implemented and tested on emulators; no provider connected ([providers](TELEPHONY_PROVIDERS.md)) |
| 6F.3 | Consent evidence, uploaded recordings and transcripts, private storage, audited access, retention | Implemented and tested on emulators ([privacy](CALL_PRIVACY_COMPLIANCE.md#recording-transcripts-and-consent)) |
| 6F.4 | Claude call summaries with checked evidence, review and suggestions | Implemented and tested on emulators; live Claude not run ([details](AI_CALL_INTELLIGENCE.md)) |
| 6F.5 | Voice assistant configuration and test-mode simulator | Implemented and tested on emulators; test mode only, no live AI calls, live Claude not run ([architecture](AI_VOICE_ARCHITECTURE.md)) |
| 6F.6 | Meetings, workflow triggers, reports | Implemented and tested on emulators ([meetings](#meetings), [workflow events](#workflow-events), [reports](#reports)) |

**No calling provider is connected, and EstateOS places no calls.** The Call button stays disabled and lists the reasons until a verified provider, an active registered line and an owner's or administrator's confirmation are all in place ([live calling](TELEPHONY_PROVIDERS.md#live-calling)). Agents log calls they make or take through the company's approved phone service.

## Calls

A `CallRecord` is EstateOS's own record of one call. Two facts are kept separate:

- **Connection status** (`callStatus`): what happened on the line. `COMPLETED` means the customer answered; `NO_ANSWER`, `BUSY`, `FAILED` and `CANCELLED` mean they did not. `INITIATED`, `RINGING` and `IN_PROGRESS` are only for provider calls in progress.
- **Outcome** (`outcome`): what the agent recorded about the conversation, such as interested, asked for a viewing or asked not to be called. An outcome can only be recorded for an answered call; the database refuses one on an unanswered call.

Derived facts (`src/modules/communications/call-state.ts`):

| Fact | Meaning |
| --- | --- |
| Answered | The connection status says the customer picked up |
| Missed | An incoming call that ended unanswered (an unanswered outgoing call is an attempt) |
| Conversation | Answered, with an outcome other than wrong number |

A dial attempt is never counted as a conversation. "Last answered call" on the lead uses answered calls only.

Other fields:
- `source`: `MANUAL` (logged by the agent) or `PROVIDER` (later, from signed provider events). Manual calls show "Logged manually" everywhere.
- `callType`: `SERVICE` (the customer asked for it), `FOLLOW_UP` (on the customer's own enquiry), `MARKETING` (unsolicited; telemarketing rules apply) or `INBOUND_ENQUIRY`.
- `counterpartyNumber`: the customer's number in E.164, always one of the numbers on the lead's contact (or the lead's own phone for older leads without a contact).

### Call states

`transition()` decides whether an incoming status changes a call. Calls only move forward (initiated, ringing, in progress, final); a final status never changes; a late or repeated status is ignored. An answered call can end only as completed or failed (dropped). Provider webhooks (6F.2) use this so retries and out-of-order deliveries cannot corrupt a call.

## Hub

`/communications` (navigation: Communications; `/workspace/communications` redirects there):

- **Overview** (`/communications`): the last 30 days of calls the member may read, with:
  - outgoing attempts, answered, missed incoming, conversations and the average answered call;
  - recent, missed and lead calls;
  - calls that need a follow-up that was not scheduled;
  - recorded outcomes;
  - pending follow-ups and scheduled viewings in the next 7 days;
  - calls by agent (owners and administrators).

  Only stored records are counted; with more than 1,000 calls in the period the page says the figures cover the latest 1,000.
- **Voice assistant** (`/communications/voice-assistant`, owners and administrators): configuration and simulated test calls ([architecture](AI_VOICE_ARCHITECTURE.md)). The tab is hidden from managers and agents.
- **Calls** (`/communications/calls`): filter by direction, status, outcome, how the call was recorded, dates (Dubai) and, for owners and administrators, agent; 25 per page.
- **Call page** (`/communications/calls/[id]`):
  - customer, agent, purpose and timings;
  - the company line and provider;
  - notes, follow-up and related viewing;
  - the calling-rule warnings that applied when the call was made;
  - the provider's signed events, with what each changed;
  - edit, and hang up for a provider call in progress.
- **Settings** (`/communications/settings`):
  - calling rules (read-only for managers and agents);
  - for owners and administrators: live-calling conditions and the confirmation statement, provider connections, company lines and the do-not-call list.

### Metrics

`src/modules/communications/metrics.ts` keeps these apart:

| Metric | Definition |
| --- | --- |
| Outgoing attempts | Finished outgoing calls |
| Answered | Outgoing calls the customer picked up (connection status only) |
| Missed | Incoming calls nobody answered |
| Conversations | Answered calls, in either direction, with an outcome recorded (wrong numbers excluded) |
| Outcomes | Counted for answered calls only |
| Average answered call | Talk time of answered calls; labelled as not a quality measure |

Calls still ringing are counted separately. Per-agent figures are counts only.

## Manual call logging

The **Log a call** dialog on the lead and contact pages records:
- direction, purpose, what happened, the number used (from the numbers on record);
- the start time (Dubai), the duration for answered calls, the outcome and notes;
- an optional related viewing (lead only) and a follow-up.

Rules:
- Calls can be logged up to 30 days after they happened, never in the future.
- Every form submission carries a `requestId`. The call ID is derived from the company, the member and that ID, so a repeated submission returns the existing call ("already logged") instead of creating a second one.
- A follow-up is scheduled through the existing `ScheduleLeadFollowUp` operation as the member (with `replaceExisting: false`, so other pending follow-ups stay), then linked to the call. If scheduling fails, the call is still saved and the agent is told.
- **Compliance rules never block a manual log**: the call already happened, and blocking would only stop agents recording it. The server evaluates the rules (with every agent's calls to the number) and returns warnings, which the panel shows.
- An outcome of *asked not to be called*, *wrong number* or *rejected the offer* adds the number to the do-not-call list in the same database transaction.

Logging writes a `CALL_LOGGED` lead activity (without the notes, which stay on the call) and an audit entry. Editing the outcome, notes or follow-up flag is a compare-and-set update by the call's agent or an owner or administrator; the connection status is never edited.

## Lead and contact pages

`CallPanel` (`src/modules/communications/components/call-panel.tsx`) shows:
- the numbers on record, with *Do not call* or *No marketing calls* badges;
- the disabled Call button and the reason;
- the last answered call and the number of calls;
- the company's calling hours and whether marketing calls are enabled;
- the call history (newest first, 20 per page) with outcome, duration, agent, notes, linked follow-up and related viewing;
- compliance warnings for the call just logged.

The contact page lists calls on the contact and on its leads that the member may read.

## Meetings

Meetings link to outside providers (Zoom, Google Meet, Teams). Calls inside EstateOS are a separate module: [video calls](VIDEO_CALLS.md).

A meeting is EstateOS's record of a meeting with a lead or contact, and its link. **The video call itself happens in the provider's own app; EstateOS does not host video calls**, and nothing is sent to the customer: the agent shares the link.

| Part | Detail |
| --- | --- |
| Scheduling | From the Meetings card on a lead or contact page: title, type, link or location, start (Dubai time), duration, agenda and invited colleagues. Repeated submissions are harmless (request ID). |
| Links | `https` only, on the provider's own hosts (`src/modules/communications/meetings.ts`): Google Meet `meet.google.com`; Teams `teams.microsoft.com`, `teams.live.com`; Zoom `zoom.us` and subdomains; Webex subdomains of `webex.com`; *Other*: any public https host (no IP addresses, `localhost` or credentials). In-person and phone meetings have no link. The database repeats the https and length checks. |
| Status | Scheduled → *Held* (with notes), *Cancelled* or *Customer did not attend*, each once (compare-and-set). Only scheduled meetings are edited. |
| Summary | For a held meeting with notes, the organizer (or an owner or administrator) can ask Claude for a summary of the notes. It uses the [call-summary pipeline](AI_CALL_INTELLIGENCE.md): minimized source, checked quotes, usage `CALL_AI` / `MEETING_SUMMARY`, the company's Claude switch. It is stored only by the server (`SaveMeetingSummary`). |
| Suggestions | Decided once each. Accepting a follow-up kind schedules a lead follow-up with the existing operation; proposal and viewing suggestions open Content Studio or the lead's viewings. |
| Pages | `/communications/meetings` (upcoming, past, all) and `/communications/meetings/[id]` |

**Who sees and changes meetings:**

| | Sees | Changes |
| --- | --- | --- |
| Owners and administrators | Every meeting | Every meeting |
| Organizer | Their meetings | Their meetings |
| Invited colleagues | Meetings they are invited to | No |
| The lead's assigned agent | Meetings on their leads | No |

Scheduling needs the same lead or contact access as logging a call.

## Workflow events

Calls and meetings start Phase 6E workflows through the existing outbox. The event is written in the same transaction as the change, so nothing is lost or invented ([AUTOMATION_ENGINE.md](AUTOMATION_ENGINE.md#triggers)).

| Event | When |
| --- | --- |
| `call.started` | A provider call is created (placed from EstateOS or received on a company line) |
| `call.completed` | An answered call ends (logged or reported) |
| `call.failed` | A call failed or dropped |
| `call.missed` | An incoming call ended unanswered |
| `call.summary_ready` | A Claude call summary was stored |
| `meeting.scheduled`, `meeting.completed` | A meeting is scheduled, or marked as held |

- **One final event per call.** Each call has one final event, using the deduplication key `call:<id>:final`, whether the call was logged manually or reported by the provider.
- **Unanswered outgoing attempts start nothing.** For manual logs, the server sets `emitEvent` with `finalCallTrigger` (`call-state.ts`), and the database refuses a log whose flag disagrees with the status and direction.
- **What conditions can use.** Workflow conditions see the call's direction, purpose, status, outcome, duration, source and agent, and the meeting's status, type, start and organizer. They also see the lead's facts through the record. They never see notes, numbers or transcripts.
- **Answered calls count as contact.** An answered call now counts as contact for `lead.contacted`.
- **New action and templates.**
  - `call.summarize` asks Claude for a call summary as the workflow's executor.
  - Templates: G (missed call → call-back task and notification), H (answered call → summary), I (meeting held → next-day follow-up).

## Reports

`/communications/reports` (all members): Dubai calendar days, up to 92 days (default the last 30).

**Scope:**
- Owners and administrators see the company, or one agent.
- Everyone else sees only the calls they made or took and the meetings they organized. The database applies the same rule, so naming another agent returns nothing.

**Figures,** counted separately:
- outgoing attempts, answered and answer rate;
- incoming and missed;
- conversations;
- *interested* and *viewing requested* outcomes;
- meetings held, scheduled, not attended and cancelled.

**Context notes on the page:**
- Average talk time is labelled as not a quality measure.
- Manual logs are counted.
- More than 5,000 calls in a period is flagged.

## API

All routes use the verified session; the company is resolved on the server. Mutations also need same-origin, the CSRF token and an `X-EstateOS-Organization` header matching the session's company (`src/modules/communications/server/http.ts`).

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/communications/leads/[leadId]/calls` | GET | Lead call panel data (`?offset=`) |
| `/api/communications/contacts/[contactId]/calls` | GET | Contact call panel data |
| `/api/communications/calls` | POST | Log a call |
| `/api/communications/calls/[callId]` | GET, PUT | Call detail; edit outcome, notes, follow-up flag |
| `/api/communications/settings` | GET, PUT | Rules (all members read; owners and administrators change) |
| `/api/communications/suppressions` | GET, POST | Do-not-call list (owners and administrators) |
| `/api/communications/suppressions/[id]/withdraw` | POST | Withdraw with a reason |
| `/api/communications/calls` | GET | Call list with filters (`direction`, `callStatus`, `outcome`, `source`, `agent`, `from`, `to`, `offset`) |
| `/api/communications/calls/dial` | POST | Start a live call on a lead (refused with reasons unless every condition holds) |
| `/api/communications/calls/[callId]/end` | POST | Hang up a provider call in progress |
| `/api/communications/dashboard` | GET | Overview data |
| `/api/communications/providers`, `/providers/[id]`, `/providers/[id]/enabled`, `/providers/[id]/verify` | GET, POST, PUT | Provider connections (owners and administrators) |
| `/api/communications/lines`, `/lines/[id]`, `/lines/[id]/registration`, `/lines/[id]/active` | POST, PUT | Company lines (owners and administrators) |
| `/api/communications/attestation`, `/attestation/revoke` | POST | The live-calling confirmation (owners and administrators) |
| `/api/communications/webhooks/[provider]/[connectionId]` | POST | Signed provider webhooks; no session ([details](TELEPHONY_PROVIDERS.md#webhooks)) |
| `/api/communications/calls/[callId]/media` | GET | Consent evidence, recordings and transcripts of a call |
| `/api/communications/calls/[callId]/consents`, `/consents/[id]/withdraw` | POST | Record or withdraw notice and consent |
| `/api/communications/calls/[callId]/recordings` | POST | Upload a recording (raw WAV or MP3 body; `X-Consent-Evidence`) |
| `/api/communications/calls/[callId]/transcripts` | POST | Upload a transcript (WebVTT, SRT or text) |
| `/api/communications/recordings/[id]/content`, `/transcripts/[id]/content` | GET | Private, audited file access |
| `/api/communications/recordings/[id]/delete`, `/transcripts/[id]/delete` | POST | Delete (owners and administrators) |
| `/api/communications/calls/[callId]/summaries` | GET, POST | Claude summaries of a call; create one (`source`: TRANSCRIPT or NOTES) |
| `/api/communications/summaries/[id]/review`, `/suggestions/[id]/decide` | POST | Review a summary; accept or dismiss a suggestion |
| `/api/communications/meetings` | GET, POST | Meetings the member may see (`when`, `status`, `leadId`, `contactId`, `page`); schedule one |
| `/api/communications/meetings/attendees` | GET | Colleagues who can be invited (names only); `isYou` marks the member asking |
| `/api/communications/meetings/[id]` | GET, PUT | A meeting; edit a scheduled one (`expectedRevision`) |
| `/api/communications/meetings/[id]/status`, `/summary`, `/suggestions/[index]/decide` | POST | Held, cancelled or no-show; Claude summary of the notes; decide a suggestion |
| `/api/communications/reports` | GET | Report (`from`, `to`, `agent` for owners and administrators) |
| `/api/communications/voice-assistant` and `/voice-assistant/sessions/**` | GET, PUT, POST | Voice assistant configuration and test calls (owners and administrators; [API](AI_VOICE_ARCHITECTURE.md#api)) |

## Security

| Area | OWNER / ADMIN | MANAGER | AGENT |
| --- | --- | --- | --- |
| Log a call | Any active lead or contact of the company | Leads assigned to them; contacts they may access | Same as MANAGER |
| Read calls | Company-wide | Calls they handled and calls on leads assigned to them | Same as MANAGER |
| Edit a call | Any call | Calls they handled | Same as MANAGER |
| Settings and do-not-call list | Change | Read the rules only | Read the rules only |
| Voice assistant (test mode) | Configure and test | No (its facts come from inventory, which managers cannot read) | No |

MANAGER access is assignment-based like the rest of the CRM, because EstateOS has no verified team or branch membership yet ([PERMISSIONS.md](PERMISSIONS.md)). Company-wide manager access needs a team-membership module first.

Every member operation runs as the signed-in member (impersonated), and the database re-checks:
- active membership;
- lead or contact access;
- that the number is on record (`CALL_NUMBER_NOT_ON_RECORD`);
- that a related viewing or follow-up belongs to the same lead;
- that an outcome is only on an answered call;
- the suppression a do-not-call outcome requires.

Guessed IDs from another company or outside the member's access return not-found. The one server-only operation, `CallComplianceFacts`, receives the company from the session and returns timestamps and statuses only (no notes or names).

## Data model

`dataconnect/schema/communications.gql`: `CommunicationSettings` (one per company), `CommunicationSuppression`, `CallRecord`, and since 6F.2 `CommunicationProviderConnection`, `CommunicationPhoneLine` and `CallProviderEvent` (plus the provider connection, provider call ID and line on `CallRecord`, unique per provider call). Every row is keyed by company with composite tenant foreign keys. Operations are in `dataconnect/connector/communications.gql` and `communication-providers.gql`.

Later sub-phases add:
- 6F.3: consent, recording and transcript tables (`communication-media.gql`);
- 6F.4: `CallAiSummary` and `CallAiSuggestion` (`communication-intelligence.gql`);
- 6F.5: `VoiceAssistantConfig` (one per company) and `VoiceAssistantTestSession` (`communication-voice.gql`), with the enum values `VOICE_ASSISTANT_UPDATED`, `VOICE_ASSISTANT_TEST_STARTED`, `VOICE_ASSISTANT` and `VOICE_TEST_SESSION`;
- 6F.6: `CommunicationMeeting` and `CommunicationMeetingAttendee` (`communication-meetings.gql`), the report query (`communication-reports.gql`), outbox inserts in the call and summary operations, and the enum values `MEETING_SCHEDULED`, `MEETING_UPDATED`, `MEETING_COMPLETED`, `MEETING_SUMMARY_CHANGED` and `MEETING`.

Shared enums gained values at the end only (`ActivityKind`: `CALL_LOGGED`, `CALL_UPDATED`, `COMMUNICATION_SETTINGS_UPDATED`, `COMMUNICATION_SUPPRESSION_CHANGED`; `AuditTargetType`: `CALL`, `COMMUNICATION_SETTINGS`, `COMMUNICATION_SUPPRESSION`). SQL Connect cannot reorder enum values ([LOCAL_DATABASE.md](LOCAL_DATABASE.md#what-caused-data-loss-before), item 8).

**Hosted rollout** (needs approval, not done): deploy the additive schema and the `communications.gql` operations with the usual reviewed SQL Connect rollout.

### SQL Connect behaviour to keep in mind

- A `@check` on a field skipped by `@include(if: false)` is denied ("no invocation"). Put such checks on an enclosing `query` block that always runs (see `viewingCheck` in `LogLeadCall`).
- `_expr` values of a field skipped by `@include` are still evaluated, so they must not produce null for non-null columns (see the suppression insert).
- An `Any` value (`payload_expr`, `metadata_expr`) cannot hold a timestamp variable, and a ternary inside it needs `dyn()` on both branches ("Failed to compute Any_Expr"); see the meeting events.
- An optional filter variable is ignored in `where` only when it is absent. An explicit `null` matches nothing, so the server omits it (see the reports, where "every agent" is an absent `agentMembershipId`).

## Testing

| Command | What it covers |
| --- | --- |
| `npm run test:communications` (38 tests) | Call states and the workflow event of each finished call; numbers and destination rules; suppressing outcomes; every compliance rule including timezones and frequency limits; metrics and per-agent reports; Twilio and Retell signatures and the live-call blockers; audio and transcript checks; call-summary evidence checks and redaction; the voice assistant rules; meeting links |
| `npm run test:dataconnect` (27 communication cases) | The stored operations: record-level access, number on record, atomic suppressions, idempotent IDs, compare-and-set edits, follow-up links, contact calls, settings bounds and tenant isolation. Also: providers, lines, the live-call gate, webhook operations; consent, recordings and transcripts; summaries and suggestions; the voice assistant; workflow events in the same transaction; meetings; report scope |
| `npm run test:communications:e2e` (32 checks) | The real app in a browser, covering 6F.1 to 6F.6 with synthetic data, isolated emulators and the invalid-key Claude path. It includes the missed-call workflow creating exactly one task, meetings from the lead page, and reports by role |
| `npm run test:persistence` | Calls (with their workflow event) and meetings survive an abrupt stop of the local database |

All data is synthetic; no real number is called. How Phase 6F is verified without a provider, the developer simulator and the verification dashboard are in [COMMUNICATION_TESTING.md](COMMUNICATION_TESTING.md).
