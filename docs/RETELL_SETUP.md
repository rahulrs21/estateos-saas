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

Retell's own numbers cannot call +971. A mobile SIM cannot be Retell's line either, because calls go out over the internet, not through the SIM. So a phone company sits underneath Retell.

- **Production:** a UAE number registered to the agency's commercial licence, brought into Retell over a SIP trunk from a UAE carrier (du or e&): Retell → **Phone Numbers** → **Connect number via SIP trunking**. Confirm the carrier and TDRA requirements first ([CALL_PRIVACY_COMPLIANCE.md](CALL_PRIVACY_COMPLIANCE.md)).
- **Testing now:** Twilio underneath Retell, showing your own UAE mobile number as the caller ID. Steps below.

### Twilio, showing your own UAE number (testing)

**Testing only.** Real leads need a line registered to the agency's licence, a legal review, and the statement in EstateOS confirmed. Twilio cannot give a UAE number that makes outgoing calls ([Twilio UAE rules](https://www.twilio.com/en-us/guidelines/ae/voice)). Showing your own mobile number is the closest option. The first test call shows whether UAE carriers pass it through, or show a foreign number instead.

**What you need:**
- your UAE mobile, the number the calls will show;
- **a second phone** to receive the test calls (a number cannot call itself).

1. **Twilio account.** Sign up at twilio.com. A trial account can only call numbers you have verified. Either upgrade (add a small balance), or also verify the second phone in step 2.
2. **Verify your UAE number.** In the Twilio Console, go to **Phone Numbers → Manage → Verified Caller IDs → Add a new Caller ID**. Enter your UAE mobile. Twilio calls it and reads out a code; enter the code.
3. **Buy one Twilio number.** Go to **Phone Numbers → Buy a number**. Any country with **Voice** works, for example the UK or US. Retell needs it on the trunk; the calls will show your UAE number instead.
4. **Create an Elastic SIP Trunk.** Go to **Elastic SIP Trunking → Trunks → Create**, and name it, for example "Retell".
   - **Termination:** choose a termination SIP URI (for example `estateos-retell.pstn.twilio.com`). Under **Authentication**, add a **Credential list** with a username and a strong password, and keep them for step 7. You can instead allow Retell's IP range `18.98.16.120/30`.
   - **Origination:** add the origination URI `sip:sip.retellai.com`.
   - **Numbers:** add the number you bought in step 3.
5. **Show your UAE number.** On the trunk's **Termination** tab, add a **SIP header manipulation** policy with a request rule: **From number → Replace with →** your UAE number in full international format (for example `+9715XXXXXXXX`).
6. **Allow calls to the UAE.** Go to **Voice → Settings → Geo permissions**. Choose **Elastic SIP Trunking** and tick **United Arab Emirates**.
7. **Import into Retell.** In Retell, go to **Phone Numbers → Import**:
   - enter the Twilio number from step 3;
   - enter the termination URI from step 4;
   - enter the username and password from step 4;
   - click **Test SIP connection**, then save;
   - set the **outbound agent** to the EstateOS agent (section 3).
8. **In EstateOS** (section 4), add the **Twilio number from step 3** as the line. Then use **Test call to my phone** with the second phone's number.

If the test call fails, check these first:
- the UAE tick in geo permissions (step 6);
- the number appearing under the trunk's **Numbers** tab (step 4);
- the From rule (step 5).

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
| Maximum call duration | 3 minutes |
| Webhook URL | `https://<staging host>/api/communications/webhooks/retell/<connection ID>` (shown in EstateOS after you add the connection) |
| Webhook events | `call_started`, `call_ended`, `call_analyzed` |

### Prompt

The call is kept short: only buy, rent or invest; area; bedrooms; budget; or a callback time. It lasts under three minutes. The same text is in EstateOS under **Calling settings → AI calling agent → Retell agent setup**, with a **Copy prompt** button. The source is `src/modules/ai-calls/retell-prompt.ts`.

Paste it, then adjust the wording if you want (keep the rules):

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
- Keep the whole call under three minutes. Never push. Ask one short question at a time.

Flow:
1. Ask if now is a good time for one minute.
2. If they are busy: ask what day and time suits them for a call from {{agent_name}}. Confirm it back, thank them and end the call.
3. If now is fine, ask only what you do not know yet. Already known: location "{{known_location}}", bedrooms "{{known_bedrooms}}",
   budget "{{known_budget}}", interest "{{property_interest}}".
   - buying, renting or investing
   - which area or community
   - number of bedrooms
   - budget
   If they mention the property type (apartment, villa, townhouse...), note it, but do not ask.
4. Say back what you heard in one sentence, say {{agent_name}} will call them with options, and ask when is a good time for that call.
5. Thank them and end the call.
```

### Post-call analysis fields

Add these under **Post-Call Analysis**. The names must match exactly; EstateOS validates every value again and ignores anything it cannot use. The short call needs only the essential ones; fields marked *(optional)* are still read if you add them.

| Name | Type | Description to give Retell |
| --- | --- | --- |
| `outcome` | Selector: `requirements_captured`, `callback_requested`, `not_interested`, `opted_out`, `wrong_number`, `wants_person` | The main result of the call |
| `callback_time` | Text | The callback date and time the lead agreed, in ISO 8601 with the UAE offset, for example 2026-12-02T16:30:00+04:00. Empty if none or unclear. |
| `callback_time_text` | Text | The lead's own words for the callback time |
| `transaction_type` | Selector: `buy`, `rent`, `invest` | |
| `purpose` *(optional)* | Selector: `live`, `invest` | |
| `preferred_location` | Text | The area or community they want |
| `property_type` *(optional)* | Text | apartment, villa, townhouse, penthouse, plot, office, retail, warehouse or commercial |
| `bedrooms` | Text | For example "studio", "2" or "2 or 3" |
| `budget_text` | Text | The budget as they said it, for example "2 to 3 million" |
| `budget_min`, `budget_max` | Number | The budget in AED, if clear |
| `timeline` *(optional)* | Text | When they want to move or buy |
| `financing` *(optional)* | Selector: `cash`, `mortgage` | |
| `project_mentioned` *(optional)* | Text | A project or listing they named |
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
