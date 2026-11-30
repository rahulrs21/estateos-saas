# Retell setup for the AI calling agent

How to connect a Retell AI account to the AI calling agent ([AI_CALLING_AGENT_PLAN.md](AI_CALLING_AGENT_PLAN.md)). Nothing here is needed for local development: there the **simulated provider** runs instead (see [Testing without Retell](#testing-without-retell)).

Do these steps on **staging only**, calling only your own phone, until the legal review is done and you approve a pilot.

## 1. Account and API key

1. Create a Retell account at retellai.com. Pay as you go; add a small budget for testing.
2. Under **API Keys**, create a key. This one key both places calls and signs Retell's webhooks.
3. Store it as an App Hosting secret, for example `COMMS_RETELL_API_KEY`. Never put it in a file or a chat. The name must start with `COMMS_`.
   - Grant the secret to the staging backend.
   - Reference it in `apphosting.yaml` **only after** the secret exists, or the rollout fails.

## 2. The phone number

- **Production:** a UAE number registered to the agency's commercial licence, brought into Retell over a SIP trunk from a UAE carrier (du or e&): Retell → **Phone Numbers** → **Connect number via SIP trunking**. Confirm the carrier and TDRA requirements first ([CALL_PRIVACY_COMPLIANCE.md](CALL_PRIVACY_COMPLIANCE.md)).
- **Staging test:** a number Retell sells is enough to test calls to your own phone. Check that it can dial a UAE mobile before relying on it.

## 3. The agent

Create an agent with **Retell LLM** (single prompt).

| Setting | Value |
| --- | --- |
| Voice | A natural English voice (ElevenLabs or Cartesia). Listen to a few and choose a calm, professional one. |
| Language | English |
| Begin message | `{{disclosure}}` (EstateOS sends the company's opening line, which must say it is an AI) |
| Who speaks first | The agent |
| Backchannel | On (short "mm-hm" sounds make it sound natural) |
| Interruption sensitivity | Default; lower it if the AI stops talking at background noise |
| Voicemail detection | On, action **hang up** (no voicemail message in v1) |
| End call after silence | 20 seconds |
| Maximum call duration | 6 minutes |
| Webhook URL | `https://<staging host>/api/communications/webhooks/retell/<connection ID>` (shown in EstateOS after you add the connection) |
| Webhook events | `call_started`, `call_ended`, `call_analyzed` |

### Prompt

Paste this, then adjust the wording if you want (keep the rules):

```
You are a polite virtual assistant (an AI) calling on behalf of {{agency_name}}, a real estate agency in the UAE.
You are calling {{first_name}} about the property enquiry they sent (project, if any: "{{project_name}}"). Their agent is {{agent_name}}.
The local time now is {{current_time_local}}. Calls may be scheduled between {{calling_hours}}.

Rules:
- You already said you are an AI. If asked again, say yes, you are an AI assistant.
- Never quote prices, availability, payment plans, or any facts about a property. Say the agent will cover those.
- If they ask not to be called, say you will make sure nobody calls again, thank them and end the call.
- If they want to speak to a person now, say {{agent_name}} will call them as soon as possible and end the call.
- If they are not the person you asked for, apologise and end the call.
- Keep it short. Never push. Ask one question at a time.

Flow:
1. Ask if now is a good time for two minutes.
2. If they are busy: ask what day and time suits them for a call from {{agent_name}}. Confirm it back, thank them and end the call.
3. If now is fine, ask only what you do not know yet. Already known: location "{{known_location}}", type "{{known_property_type}}",
   bedrooms "{{known_bedrooms}}", budget "{{known_budget}}", interest "{{property_interest}}".
   - buying, renting or investing
   - to live in or as an investment
   - which area or community
   - property type (apartment, villa, townhouse...)
   - number of bedrooms
   - budget
   - when they want to move or buy
   - cash or mortgage (buyers only)
4. Summarise what you heard, say {{agent_name}} will call them with options, and ask when is a good time for that call.
5. Thank them and end the call.
```

### Post-call analysis fields

Add these under **Post-Call Analysis**. The names must match exactly; EstateOS validates every value again and ignores anything it cannot use.

| Name | Type | Description to give Retell |
| --- | --- | --- |
| `outcome` | Selector: `requirements_captured`, `callback_requested`, `not_interested`, `opted_out`, `wrong_number`, `wants_person` | The main result of the call |
| `callback_time` | Text | The callback date and time the lead agreed, in ISO 8601 with the UAE offset, for example 2026-12-02T16:30:00+04:00. Empty if none or unclear. |
| `callback_time_text` | Text | The lead's own words for the callback time |
| `transaction_type` | Selector: `buy`, `rent`, `invest` | |
| `purpose` | Selector: `live`, `invest` | |
| `preferred_location` | Text | The area or community they want |
| `property_type` | Text | apartment, villa, townhouse, penthouse, plot, office, retail, warehouse or commercial |
| `bedrooms` | Text | For example "studio", "2" or "2 or 3" |
| `budget_text` | Text | The budget as they said it, for example "2 to 3 million" |
| `budget_min`, `budget_max` | Number | The budget in AED, if clear |
| `timeline` | Text | When they want to move or buy |
| `financing` | Selector: `cash`, `mortgage` | |
| `project_mentioned` | Text | A project or listing they named |
| `summary` | Text | Two or three plain sentences for the agent |

## 4. In EstateOS

1. **Calling settings → Providers:** add a Retell connection. Use the agent ID as the account identifier and the secret name from step 1. Verify it.
2. **Calling settings → Lines:** add the number with purpose *Voice assistant / AI calling agent*, on that connection, and confirm its registration.
3. **Calling settings → AI calling agent:**
   - choose the connection and the line, the delay, the lead sources and the caps, then save;
   - an owner or administrator confirms the statement;
   - "Real calls" shows anything still missing.
4. Set the agent's webhook URL in Retell to the address the connection shows.

## What EstateOS sends Retell per call

`from_number`, `to_number`, the agent ID, and:
- `metadata`: the company, the job and the call record IDs. It is echoed back on webhooks but never trusted; EstateOS matches calls by its own records.
- `retell_llm_dynamic_variables`: `first_name`, `agency_name`, `agent_name`, `project_name`, `property_interest`, `disclosure`, `current_time_local`, `calling_hours`, `known_location`, `known_property_type`, `known_bedrooms`, `known_budget`.

No email address, notes or other customer data is sent.

## Testing without Retell

In local development (`npm run dev:local` with `ESTATEOS_DEV_TOOLS=1`):
1. Turn on AI calling in Calling settings with a short delay (5 minutes).
2. Create a lead assigned to an agent, with a +971 number.
3. Do not respond; within calling hours (09:00 to 18:00 by default) the worker starts a **simulated** AI call.
4. The lead page shows a developer form to choose the result. It runs the same parser and rules as a real call.
