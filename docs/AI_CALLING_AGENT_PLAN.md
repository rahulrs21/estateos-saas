# AI calling agent for new leads (plan)

**Status: v1 built on branch `feature/ai-calling` (2026-11-30), tested with the simulated provider; no real call has been placed.** Planned 2026-11-27, revised 2026-11-30.

## Build status (v1)

| Step | State |
| --- | --- |
| AC.1 First response: `Lead.firstResponseAt` set once by a call, a sent reply, a meeting, a viewing, a status or stage change past NEW, or **I'm handling this** | Built |
| AC.2 Settings, jobs and the worker (`src/modules/ai-calls/server/worker.ts`, run by the automation tick) | Built |
| AC.3 Outcomes: callback follow-up, empty lead fields filled, suggestions, opt-out suppression, one retry | Built |
| AC.4 Retell: `placeAiCall`, `call_analyzed` read for AI calls only | Built, not tried against a real account |
| AC.5 Calling settings section; lead card with countdown, result, suggestions and the developer simulator | Built |
| Leads list: "Call back <time>" (red when overdue) and "Requirements captured" badges, and an **AI call** filter | Built |
| Dashboard speed to lead; browser test of the AI call screens | Not built yet |
| AC.7 Retell sandbox on staging, AC.8 pilot | Needs a Retell account, a number and approval ([RETELL_SETUP.md](RETELL_SETUP.md)) |

v1 differs from the plan below in three places: there is **no live meeting booking** (and so no mid-call function endpoints): results come only from Retell's post-call analysis. The default delay is **30 minutes**. AI calls keep to the stricter of the calling hours and the marketing hours (09:00 to 18:00 by default).

## Goal

When a new lead arrives and **no person responds within 30 minutes** (company setting), an AI assistant phones the lead:

1. It says it is an AI assistant calling for the agency about the lead's enquiry, and asks if now is a good time.
2. If the lead is busy, it asks for the best date and time to call back and records it.
3. If the lead is free, it asks a short, fixed set of questions about their needs (see [Requirement capture](#requirement-capture)) and saves the answers on the lead.
4. It then books a meeting (call, video or office visit) with the assigned agent, or takes a callback time.
5. The assigned agent gets the outcome in EstateOS: the captured requirements, and a booked meeting or a callback task at the time the lead chose.

## Platform choice (checked 2026-11-30)

Retell covers each part of this: outbound calls through its API with per-call variables, ElevenLabs, Cartesia and OpenAI voices that handle interruptions and short acknowledgements ("mm-hm"), calls to EstateOS functions during the call, and post-call analysis with custom extraction fields. Alternatives considered: ElevenLabs Agents (best voice quality, strongest Arabic), Vapi (more developer control, similar cost), Bland AI, Synthflow (no-code, less control). **Decision: Retell**, because the adapter, signed webhooks and call state machine already exist in EstateOS. Retell's Arabic leans Saudi/Gulf; test it before offering Arabic.

**Language: English only for v1 and the pilot.** Arabic comes later, after Gulf Arabic voices and transcription are tested.

The AI never replaces the agent. It only fills the gap when nobody responded in time, and every outcome ends with a person following up.

## What already exists and gets reused

| Existing piece | Where | Used for |
| --- | --- | --- |
| Retell adapter, signed webhooks, call state machine | `src/modules/communications/providers/retell.ts`, [TELEPHONY_PROVIDERS.md](TELEPHONY_PROVIDERS.md) | Call status events (`call_started`, `call_ended`, `call_analyzed`). Today `initiateCall` refuses for Retell; this plan changes that, for AI calls only. |
| Company lines, verified connections, `COMMS_*` secret names | Communications settings | The caller ID and the Retell API key |
| Calling rules, do-not-call list, per-number limits | `compliance.ts`, `dial-policy.ts`, [CALL_PRIVACY_COMPLIANCE.md](CALL_PRIVACY_COMPLIANCE.md) | Checked before every AI call, exactly as for an agent's call |
| Voice assistant config and its rules (disclosure first, opt-out and "talk to a person" handled, limits) | `voice.ts`, [AI_VOICE_ARCHITECTURE.md](AI_VOICE_ARCHITECTURE.md) | Disclosure text, opt-out handling, turn and time limits |
| Meetings and follow-ups | `CommunicationMeeting`, `LeadFollowUp`, `ScheduleLeadFollowUp` | The booked meeting and the callback task |
| Worker tick with leases and idempotent jobs | `/api/internal/automations/tick`, `src/modules/automations/server/engine.ts` | The response timer (default 30 minutes), without anything waiting in memory |
| Transcripts, consent evidence, retention, Claude call summaries | 6F.3 and 6F.4 | Storing what was said, under the same consent and retention rules |
| Notifications, lead timeline, audit log | Existing | Telling the agent and keeping evidence |

## The flow

```
lead created (any source: form, Meta Lead Ads, portal, manual)
        │
        ▼
AiCallJob created in the same transaction  ── dueAt = createdAt + 30 min
        │                                       (moved to the next allowed calling time
        │                                        when the lead arrives outside hours)
        ▼
worker tick finds the due job
        │
        ▼
re-check everything ──any fails──► job SKIPPED with the reason (shown on the lead)
  • nobody responded yet (firstResponseAt is empty)
  • AI calling on for the company, the lead's source and the lead's consent
  • calling rules: do-not-call, hours, per-number limits, valid +971 number
  • daily AI-call cap and budget not reached
        │ all pass
        ▼
claim the job (compare-and-set) → CommunicationCall created (source AI_AGENT, INITIATED)
        │
        ▼
Retell create-phone-call (from the company line, to the lead's number,
metadata: org, lead, job; dynamic variables: first name, agency, project, agent name)
        │
        ▼
during the call Retell calls EstateOS functions:
  get_available_slots · book_meeting · record_callback · opt_out · not_interested
        │
        ▼
call_analyzed carries the requirement fields (post-call analysis)
        │
        ▼
call_ended / call_analyzed webhooks → outcome saved on the job and the call
        │
        ▼
empty lead fields filled · conflicts kept as suggestions
agent notified · timeline entry · meeting or callback follow-up created
```

### Outcomes

| Outcome | What EstateOS does |
| --- | --- |
| MEETING_BOOKED | `CommunicationMeeting` with the assigned agent as organiser; follow-up "confirm meeting"; agent notified |
| CALLBACK_REQUESTED | `LeadFollowUp` of kind CALLBACK at the date and time the lead gave (company timezone), assigned to the agent; agent notified; the lead shows "Wants a call back Tue 2 Dec, 16:30" |
| NOT_INTERESTED | Lead note; marketing suppression for the number (same as the agent outcome *rejected the offer*); no further AI calls |
| OPTED_OUT | `CommunicationSuppression` scope ALL, source AI_CALL; no further calls of any kind |
| WANTS_PERSON_NOW | Agent notified as urgent; optional warm transfer later (see phases) |
| NO_ANSWER / VOICEMAIL / BUSY | One retry after a set delay if the rules allow, then stop; agent notified "AI could not reach the lead". No voicemail message in the first version. |
| WRONG_NUMBER | Suppression ALL, lead flagged |
| FAILED | Agent notified; no retry on configuration errors |
| REQUIREMENTS_CAPTURED | Combined with MEETING_BOOKED or CALLBACK_REQUESTED when the lead answered the questions. Empty lead fields filled; conflicts saved as suggestions; timeline note "AI-captured requirements" |

A busy lead's call is short: disclosure, "when is a better time?", `record_callback`, polite goodbye. The requirement questions are only asked when the lead says now is fine.

## Requirement capture

### Questions (fixed list, English, v1)

The AI asks only what the lead has not already given (the form answers are passed in as dynamic variables), and the lead can skip any question.

1. Buying or renting?
2. To live in or as an investment?
3. Which area or community?
4. Property type (apartment, villa, townhouse, …)?
5. How many bedrooms?
6. Budget (or monthly/annual rent)?
7. When are you looking to move or buy?
8. Cash or mortgage? (buyers only)
9. Any specific project or listing you saw?

It never quotes prices, availability or payment plans; it says the agent will cover those.

### How answers come back

Retell post-call analysis fields, returned on `call_analyzed`:

| Retell field | Type | Lead field |
| --- | --- | --- |
| `transaction_type` | selector: BUY / RENT | `transactionType` |
| `preferred_location` | text | `preferredLocation` |
| `property_type` | selector, mapped to the `PropertyType` enum | `propertyType` |
| `bedrooms` | text (e.g. "2", "studio", "3-4") | `bedroomPreference` |
| `budget_min`, `budget_max` | number, AED | `budgetMin`, `budgetMax` |
| `purpose` | selector: LIVE / INVEST | new field or note |
| `timeline` | text | new field or note |
| `financing` | selector: CASH / MORTGAGE / UNKNOWN | new field or note |
| `project_mentioned` | text | note (matched to a project only by the agent) |
| `requirements_summary` | text | timeline note |

### Saving rule (decided 2026-11-30)

- The server validates every field against a schema (sane budget range, known enum values, max lengths) before any write. Invalid values go into the note, never into a field.
- **Only empty lead fields are filled.** A value entered by the lead's form or by an agent is never overwritten.
- When the AI's answer differs from an existing value, it is saved as a `LeadRequirementSuggestion`. The agent sees it on the lead card with **Accept** / **Discard**.
- Each filled field and each accepted suggestion is audited with source AI_CALL and the call ID.
- If the company has transcripts off, the structured fields are still kept (they are the outcome of the call), but the transcript is not downloaded.

## Decisions to make

### 1. What counts as "the agent responded"

There is no first-response field on `Lead` today. Proposed: add `firstResponseAt` and `firstResponseKind`, set once (never overwritten) by the first of:

- an agent's call started or logged on the lead (any result);
- a WhatsApp or email reply sent from the inbox on the lead's conversation;
- a meeting or viewing scheduled;
- the lead's status moved past NEW;
- the agent pressing **I'm handling this** on the lead.

Opening the lead or adding an internal note does **not** count. This field is also useful on its own: speed-to-lead reporting on the dashboard.

**Recommended:** all five above. Confirm whether a status change alone should count.

### 2. Who answers the lead's questions

| Option | How | Trade-off |
| --- | --- | --- |
| **A. Scripted agent: requirements + scheduling (recommended for v1)** | Retell's own LLM with a short, fixed prompt, a fixed list of requirement questions and the functions above. It does not quote prices, availability or payment plans; it says the agent will cover those in the meeting. | No separate service needed. Low risk of the AI saying something wrong, because it says almost nothing about property. |
| B. Property-aware agent | Retell custom-LLM WebSocket to an EstateOS voice service that reuses the 6F.5 fact sheet and `checkVoiceReply` with Claude | Answers questions, with the existing checks. Needs a small long-running service outside Next.js (App Hosting route handlers cannot hold a WebSocket), more latency work and more testing. |

**Recommended:** A first, B later only if agencies ask for it. The goal is to learn what the lead needs and book the meeting, not to sell on the call.

### 3. Calling hours and the response delay

- The delay is a company setting (5–120 minutes, default 30).
- A lead that arrives at 23:40 is not called at 00:10. The job moves to the next allowed time (company calling hours, default 08:00–21:00; 09:00–18:00 if legal review says these calls count as marketing). The agent still has until then to respond first.
- Optional: only run during the agents' business hours, so the AI covers evenings and weekends but not office hours.

### 4. Number, provider and UAE rules

- **Caller ID must be a UAE number registered to the agency's commercial licence** ([CALL_PRIVACY_COMPLIANCE.md](CALL_PRIVACY_COMPLIANCE.md)). Twilio offers only UAE toll-free numbers, so the likely route is a UAE carrier SIP trunk (du or e&) imported into Retell. This must be confirmed with Retell and a UAE carrier before any build.
- Retell's outbound API (`POST /v2/create-phone-call`, with `from_number`, `to_number`, per-call `retell_llm_dynamic_variables` and metadata) covers what is needed. Arabic speech recognition and voice quality, and how Retell signs custom-function requests, must be checked in Retell's documentation and a sandbox.
- **This changes a recorded decision.** [AI_VOICE_ARCHITECTURE.md](AI_VOICE_ARCHITECTURE.md) says outbound AI calling is out of scope, and the workflow engine deliberately cannot place calls. This feature needs your explicit approval and the legal review below; it is built as its own module with its own gate, **not** as a workflow action.

### 5. Consent

The lead asked to be contacted, but not necessarily by an AI. Proposed:

- website forms and landing pages get a line under the submit button: "We may call you, including through our AI assistant, about this enquiry";
- Meta Lead Ads forms get the same wording in the form's custom disclaimer;
- each lead source has an **AI call allowed** switch; leads from sources without the wording are never called by the AI;
- the AI disclosure is always spoken first (the existing 6F.5 rule).

### 6. Recording and transcripts

Retell produces a transcript by default. Storing it uses the existing rules: the company recording switch, the notice spoken at the start, consent evidence written automatically for the call (method *recorded announcement*), retention and deletion. If the company has recording off, only the structured outcome is kept and the transcript is not downloaded.

## Data model additions

| Table / field | Purpose |
| --- | --- |
| `Lead.firstResponseAt`, `Lead.firstResponseKind` | Set once, by the server, in the same transaction as the responding action |
| `AiCallSettings` (one per company) | Enabled, delay minutes, hours mode, max attempts (1–2), retry delay, languages, disclosure and greeting, Retell agent ID, company line, daily call cap, monthly minute cap, revision |
| `AiCallJob` | Lead, status (SCHEDULED → CLAIMED → CALLING → DONE / SKIPPED / CANCELLED / FAILED), dueAt, attempt, claim token and lease, skip reason, outcome, the call it made. Unique per lead and attempt, so a lead is never called twice by mistake. |
| `CommunicationCall.source = AI_AGENT` | AI calls appear in the call list and lead timeline like other calls, clearly labelled |
| `AiCallOutcome` (on the job) | Outcome, requested callback time, chosen meeting slot, short summary, the lead's language, `requirements` (JSON, schema-validated) and which lead fields were filled |
| `Lead.purpose`, `Lead.timeline`, `Lead.financing` | Only if no existing field already holds these (check when building) |
| `LeadRequirementSuggestion` | AI answers that conflict with a value already on the lead: field, current value, suggested value, call, status (PENDING / ACCEPTED / DISCARDED) |
| `LeadFollowUp.kind = CALLBACK` | The callback task the agent sees |
| `CommunicationSuppression.source = AI_CALL` | Opt-outs and wrong numbers captured by the AI |

All writes go through server-only (`NO_ACCESS`) operations that re-check the company and the job, as the existing provider operations do.

## Security

- **No organisation ID from Retell is trusted.** Webhooks keep the existing `…/webhooks/retell/{connectionId}` route and signature check; the company comes from the connection row.
- **Function endpoints** (`/api/communications/ai-calls/functions/{name}`): accepted only with a valid Retell signature, for a call ID that belongs to an AI call job in CALLING state. Each function can only touch that job's lead: it can list the assigned agent's free slots, create one meeting, record one callback, or record an opt-out. It cannot read other leads, change the lead's details or send messages.
- Slot lists contain times only, never other customers' meetings.
- Callback times are validated: in the future, within 30 days, inside company calling hours; otherwise the AI is told to ask again.
- Caps per company per day, and a global kill switch for owners and administrators. Every settings change, call placed, skip and outcome is audited.

## Interface

- **Settings → Calling → AI calling agent:** on/off, delay, hours, retries, languages, disclosure and greeting text, which lead sources are allowed, caps, the line to call from, and a **Test call to my phone** button (owner or administrator, to their own verified number only).
- **Lead detail:** a card while a job is pending: "AI assistant will call in 27:12 unless someone responds", with **I'm handling this** and **Call now myself**. After the call: outcome, captured requirements (fields filled marked "from AI call"), conflicting suggestions with Accept / Discard, requested callback time or booked meeting, transcript (when kept) and a Claude summary (6F.4).
- **Leads list:** a badge for "AI booked a meeting" and "Callback requested" and "Requirements captured", and a filter for them.
- **Dashboard:** speed to first response, share of leads the AI called, and AI outcomes.

## Races and edge cases

- **The agent responds while the AI is about to dial.** The job re-checks `firstResponseAt` after claiming and immediately before calling Retell; if set, it is cancelled. If the call is already ringing, it continues and the agent sees "AI is on the call with this lead".
- **Duplicate leads** for the same number within 24 hours: one AI call only.
- **Unassigned lead:** the AI can still take a callback request; booking a meeting needs an assigned agent, so it offers a callback instead.
- **The lead calls back the company line:** handled by the line's normal routing, not the AI (incoming AI answering is a separate, later decision).
- **Retell or the carrier is down:** the job fails after its retries, and the agent is told to call manually.

## Phases

| Step | Scope | Can be tested without real calls |
| --- | --- | --- |
| A. First response | `firstResponseAt` on every responding action, "I'm handling this", speed-to-lead on the dashboard | Yes |
| B. Jobs and settings | `AiCallSettings`, `AiCallJob`, the worker scan, all checks, skip reasons, the lead card and countdown. A **simulated provider** completes jobs with chosen outcomes. | Yes |
| C. Outcomes into the CRM | Meetings, callback follow-ups, suppressions, notifications, timeline, function endpoints tested with locally signed requests | Yes |
| D. Retell sandbox | Real `create-phone-call`, Retell agent and prompt, signed function calls, webhooks; test calls to your own phone on staging only | Needs Retell account, number and approval |
| E. Pilot | One company, English, requirements + scheduling, a daily cap of a few calls | Needs legal sign-off |
| F. Later | Arabic, warm transfer to an online agent, WhatsApp fallback after no answer (using approved templates), option B property-aware agent | — |

## Testing

- Unit: requirement parsing (budgets such as "1.5 million", "around 2 to 3 million", ranges, property-type mapping), the fill-only-empty rule and conflict suggestions, the timer and hours maths (late-night leads, weekends, timezone), first-response rules, callback time validation, outcome mapping, function input validation.
- SQL Connect emulator: set-once `firstResponseAt`, one job per lead and attempt, compare-and-set claims, server-only writes, tenant isolation, suppression on opt-out.
- Browser (simulated provider): countdown shown, "I'm handling this" cancels the job, each outcome appears on the lead and creates the right task or meeting, captured requirements fill empty fields and conflicts can be accepted or discarded, managers and agents cannot change the settings.
- Signed webhook and function tests with locally signed requests, as for the existing Retell tests. No live call without your go-ahead.

## Costs and billing (to decide)

### What Retell charges (checked 2026-11-27, confirm on retellai.com/pricing)

- Pay as you go, no platform fee: about **$0.07–0.31 a minute** depending on the voice and LLM chosen (voice infrastructure about $0.055, plus voice and LLM).
- Telephony: $0.015 a minute on a Retell US number; no Retell charge when the carrier comes in over SIP (the UAE carrier then bills its own rate).
- $10 free credit (about 60 minutes) and 20 simultaneous calls to start; enterprise pricing above about $3,000 a month.
- Rough cost per AI call: 1–3 minutes × (Retell + UAE carrier rate) ≈ $0.20–0.60. Unanswered attempts cost little.

### Who holds the Retell account

**Recommended: one EstateOS platform account.** Agencies never sign up with Retell; EstateOS places the calls, records each call's minutes from the `call_ended` webhook against the company, and enforces the company's cap. The alternative, each agency bringing its own Retell key, is harder for agencies and does not fit the current secret-name design (secrets are server environment variables, not per-tenant values).

### How customers pay

| Option | Verdict |
| --- | --- |
| Each individual agent buys it | **Not recommended.** Leads are routed by round robin, so a lead given to an agent who has not bought it gets no AI call, and the response promise breaks unpredictably. Calls also go out from the company's licensed line under company-level rules and consent. |
| **Company add-on with included minutes (recommended)** | An owner or administrator turns it on for the company, for example a monthly fee with a bundle of minutes, then a per-minute rate above it, with a hard monthly cap the owner sets. Owners can still choose which agents' leads it covers (all agents, or selected agents), which gives the per-agent control without per-agent billing. |
| Included in a higher plan | Possible later (for example a Pro plan with some minutes included), once real usage shows what it costs. |

Charging is not built until the subscriptions and billing phase (payment processing is out of scope for now). Until then the minute meter and caps work on their own, and usage is visible to the company and to platform administrators.

## Needs your approval or outside review

1. **Approval to do outbound AI calling at all**, which reverses the current "out of scope" decision.
2. UAE legal review: whether a call about the lead's own enquiry is marketing under Cabinet Resolution 56 of 2024, whether an AI may place it, the disclosure wording, recording notice and the consent text on forms.
3. A UAE number registered to the agency and a carrier route into Retell (SIP trunk), and TDRA requirements for it.
4. A Retell account and budget for sandbox testing.
5. The decisions above: what counts as a response, option A or B, hours mode, retries, which lead sources.
