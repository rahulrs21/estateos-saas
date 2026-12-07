/*
 * The Retell agent set-up EstateOS expects (docs/RETELL_SETUP.md). The prompt and
 * the post-call fields are pasted into Retell by an administrator; the settings
 * page shows them with a Copy button so the page and the guide always match.
 * The call is kept short (decided 2026-12-07): only the essentials, about 3 minutes.
 */

/** Paste into the Retell agent (Retell LLM, single prompt). {{…}} values are sent by EstateOS on every call. */
export const RETELL_AGENT_PROMPT = `You are a polite virtual assistant (an AI) calling on behalf of {{agency_name}}, a real estate agency in the UAE.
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
5. Thank them and end the call.`;

/** Retell agent settings that matter for EstateOS. */
export const RETELL_AGENT_SETTINGS: Array<{name: string; value: string}> = [
  {name: "Begin message", value: "{{disclosure}}"},
  {name: "Who speaks first", value: "The agent"},
  {name: "Language", value: "English"},
  {name: "Voicemail detection", value: "On, action: hang up"},
  {name: "End call after silence", value: "20 seconds"},
  {name: "Maximum call duration", value: "3 minutes"},
  {name: "Webhook events", value: "call_started, call_ended, call_analyzed"},
];

/** Post-call analysis fields; names must match exactly. Essential ones drive the lead update; the rest are optional. */
export const RETELL_POST_CALL_FIELDS: Array<{name: string; type: string; essential: boolean}> = [
  {name: "outcome", type: "Selector: requirements_captured, callback_requested, not_interested, opted_out, wrong_number, wants_person", essential: true},
  {name: "callback_time", type: "Text: ISO date-time with the UAE offset, e.g. 2026-12-02T16:30:00+04:00", essential: true},
  {name: "callback_time_text", type: "Text: the lead's own words for the callback time", essential: true},
  {name: "transaction_type", type: "Selector: buy, rent, invest", essential: true},
  {name: "preferred_location", type: "Text: the area or community", essential: true},
  {name: "bedrooms", type: "Text: e.g. studio, 2, 2 or 3", essential: true},
  {name: "budget_text", type: "Text: the budget as they said it", essential: true},
  {name: "budget_min", type: "Number: AED, if clear", essential: true},
  {name: "budget_max", type: "Number: AED, if clear", essential: true},
  {name: "summary", type: "Text: two or three plain sentences for the agent", essential: true},
  {name: "property_type", type: "Text: apartment, villa, townhouse, penthouse, plot, office, retail, warehouse or commercial", essential: false},
  {name: "purpose", type: "Selector: live, invest", essential: false},
  {name: "timeline", type: "Text: when they want to move or buy", essential: false},
  {name: "financing", type: "Selector: cash, mortgage", essential: false},
  {name: "project_mentioned", type: "Text: a project or listing they named", essential: false},
];
