import { localMoment } from "../communications/compliance";

/*
 * What the AI says first, and how it names the agency and the agent (2026-12-21: the
 * caller should hear a greeting, where the call is from, and the agent's name clearly).
 * The company's opening line may use {{greeting}}, {{first_name}}, {{agency_name}} and
 * {{agent_name}}; EstateOS fills them before each call, so Retell receives plain text.
 */

export const OPENING_PLACEHOLDERS = ["{{greeting}}", "{{first_name}}", "{{agency_name}}", "{{agent_name}}"] as const;

export const DEFAULT_OPENING_LINE = "{{greeting}} {{first_name}}, this is the virtual assistant, an AI, calling from {{agency_name}} about the property enquiry you sent us.";

/** The first default (until 2026-12-21). Companies that never changed it get the new one. */
export const LEGACY_OPENING_LINE = "Hi, this is the virtual assistant, an AI, calling on behalf of the agency about your property enquiry.";

/** The company name as it should be spoken: without bracketed notes such as "(Sample Data)". */
export function spokenAgencyName(name: string | null | undefined): string {
  return (name ?? "").replace(/\s*[([{][^)\]}]*[)\]}]\s*/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

/** "Good morning" before 12:00, "Good afternoon" before 17:00, then "Good evening", in the company's timezone. */
export function timeGreeting(now: Date, timeZone: string): string {
  const hour = Number(localMoment(now, timeZone).time.slice(0, 2));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** How the AI refers to the person who will call: "our agent Sara from Demo Realty". */
export function agentReference(agentFirstName: string, agency: string): string {
  const who = agentFirstName.trim() ? `our agent ${agentFirstName.trim()}` : "one of our agents";
  return agency ? `${who} from ${agency}` : who;
}

/** The opening line with its placeholders filled; empty values leave no stray spaces or commas. */
export function buildOpeningLine(template: string, values: {greeting: string; firstName: string; agency: string; agentName: string}): string {
  const text = (template.trim() === LEGACY_OPENING_LINE ? DEFAULT_OPENING_LINE : template)
    .replaceAll("{{greeting}}", values.greeting)
    .replaceAll("{{first_name}}", values.firstName.trim())
    .replaceAll("{{agency_name}}", values.agency || "our agency")
    .replaceAll("{{agent_name}}", values.agentName.trim() || "our agent");
  return text.replace(/\s+,/g, ",").replace(/\s{2,}/g, " ").replace(/^,\s*/, "").trim().slice(0, 500);
}

/** The variables every AI call sends Retell for the greeting and names. */
export function namingVariables(input: {now: Date; timeZone: string; organizationName: string | null | undefined; clientFirstName: string; agentFirstName: string; openingLine: string}) {
  const agency = spokenAgencyName(input.organizationName);
  const greeting = timeGreeting(input.now, input.timeZone);
  return {
    greeting,
    agency_name: agency,
    agent_name: input.agentFirstName.trim(),
    agent_reference: agentReference(input.agentFirstName, agency),
    disclosure: buildOpeningLine(input.openingLine, {greeting, firstName: input.clientFirstName, agency, agentName: input.agentFirstName}),
  };
}
