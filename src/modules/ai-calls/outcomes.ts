import type { CommunicationRules } from "../communications/compliance";
import { localMoment } from "../communications/compliance";
import type { SuppressionReason, SuppressionScope } from "../communications/model";
import type { AiCallAnalysis } from "./analysis";
import { AI_CALL_OUTCOME_LABELS, isUnreached, type AiCallOutcome, type AiCallSettings } from "./model";
import { describeRequirements, planRequirementWrites, REQUIREMENT_FIELD_LABELS, type LeadRequirementValues, type RequirementPlan } from "./requirements";
import { checkCallbackTime, nextAiCallTime } from "./schedule";

/*
 * What EstateOS does with a finished AI call. Every outcome ends with a person:
 * a follow-up for the assigned agent, or (opt-out, wrong number) a suppression
 * so nobody calls again. Pure, so the rules are tested without a database.
 */

export interface OutcomeInput {
  now: Date;
  analysis: AiCallAnalysis;
  attempt: number;
  settings: Pick<AiCallSettings, "maxAttempts" | "retryDelayMinutes">;
  rules: CommunicationRules;
  lead: LeadRequirementValues;
}

export interface OutcomePlan {
  outcome: AiCallOutcome;
  /** The agent's follow-up, or null when the call needs none (opt-out, wrong number, retry pending). */
  followUp: {dueAt: Date; title: string} | null;
  callbackAt: Date | null;
  requirements: RequirementPlan | null;
  suppression: {scope: SuppressionScope; reason: SuppressionReason} | null;
  /** When the next attempt is due, for an unanswered first attempt. */
  retryAt: Date | null;
  urgent: boolean;
  notification: {title: string; body: string};
  /** The timeline note (no transcript, only what the AI captured). */
  note: string;
}

const NO_REQUIREMENTS: AiCallOutcome[] = ["OPTED_OUT", "WRONG_NUMBER", "NO_ANSWER", "VOICEMAIL", "BUSY", "FAILED"];

function formatLocal(at: Date, timeZone: string) {
  const {date, time} = localMoment(at, timeZone);
  return `${date} ${time}`;
}

function describeValue(field: keyof typeof REQUIREMENT_FIELD_LABELS, value: unknown) {
  if (typeof value === "number") return `AED ${value.toLocaleString("en-US")}`;
  return String(value).replaceAll("_", " ").toLowerCase().replace(/^\w/, c => c.toUpperCase());
}

export function planOutcome(input: OutcomeInput): OutcomePlan {
  const {analysis, now, rules} = input;
  const outcome = analysis.outcome;
  const soon = new Date(now.getTime() + 60_000);
  const label = AI_CALL_OUTCOME_LABELS[outcome];
  const hasAnswers = Object.keys(analysis.requirements).length > 0 && !NO_REQUIREMENTS.includes(outcome);
  const requirements = hasAnswers ? planRequirementWrites(input.lead, analysis.requirements) : null;
  const plan: OutcomePlan = {
    outcome, followUp: null, callbackAt: null, requirements, suppression: null, retryAt: null, urgent: false,
    notification: {title: `AI call: ${label.toLowerCase()}`, body: ""}, note: "",
  };

  if (outcome === "CALLBACK_REQUESTED") {
    const check = checkCallbackTime(analysis.callbackAt, now, rules);
    if (check.ok) {
      plan.callbackAt = check.at;
      plan.followUp = {dueAt: check.at, title: "AI call: the lead asked for a call back at this time"};
      plan.notification.body = `Call back ${formatLocal(check.at, rules.timeZone)}.`;
    } else {
      plan.followUp = {dueAt: soon, title: "AI call: the lead asked for a call back (time unclear)"};
      plan.notification.body = analysis.callbackText ? `The lead said: "${analysis.callbackText}".` : "Call the lead back soon.";
    }
  } else if (outcome === "OPTED_OUT") {
    plan.suppression = {scope: "ALL", reason: "OPT_OUT"};
    plan.notification.body = "The number was added to the do-not-call list.";
  } else if (outcome === "WRONG_NUMBER") {
    plan.suppression = {scope: "ALL", reason: "WRONG_NUMBER"};
    plan.notification.body = "Check the lead's number; it was added to the do-not-call list.";
  } else if (outcome === "NOT_INTERESTED") {
    plan.suppression = {scope: "MARKETING", reason: "OFFER_REJECTED"};
    plan.followUp = {dueAt: soon, title: "AI call: the lead said they are not interested"};
    plan.notification.body = "No marketing calls to this number. Review the lead.";
  } else if (isUnreached(outcome)) {
    const retry = input.attempt < input.settings.maxAttempts ? nextAiCallTime(new Date(now.getTime() + input.settings.retryDelayMinutes * 60_000), rules) : null;
    if (retry) {
      plan.retryAt = retry;
      plan.notification.body = `The AI will try again at ${formatLocal(retry, rules.timeZone)} unless someone calls first.`;
    } else {
      plan.followUp = {dueAt: soon, title: "AI call: could not reach the lead, please call"};
      plan.notification.body = "The AI could not reach the lead.";
    }
  } else if (outcome === "FAILED") {
    plan.followUp = {dueAt: soon, title: "AI call failed: please call the lead"};
    plan.notification.body = "The AI call could not be placed. Call the lead yourself.";
  } else {
    // REQUIREMENTS_CAPTURED or WANTS_PERSON: the agent calls next, with what the AI learned.
    plan.urgent = outcome === "WANTS_PERSON";
    plan.followUp = {dueAt: soon, title: outcome === "WANTS_PERSON" ? "AI call: the lead wants to talk to an agent" : "AI call: requirements captured, call the lead"};
    // What the client said, so the agent sees it in the notification without opening the lead.
    const said = requirements ? describeRequirements(analysis.requirements) : "";
    const differs = requirements?.suggestions.length ? " Some answers differ from the lead: review them on the lead." : "";
    plan.notification.body = said ? `The client said: ${said}.${differs}`
      : outcome === "WANTS_PERSON" ? "Call the lead now. The AI promised a call from you." : "Open the lead for the details.";
  }
  // Anything else the client told the AI (a callback, a "not interested") still shows what was captured.
  if (outcome === "CALLBACK_REQUESTED" || outcome === "NOT_INTERESTED") {
    const said = requirements ? describeRequirements(analysis.requirements) : "";
    if (said) plan.notification.body = `${plan.notification.body} The client said: ${said}.`;
  }
  plan.notification.body = plan.notification.body.slice(0, 500);

  const lines = [`AI call: ${label}.`];
  if (plan.callbackAt) lines.push(`Callback: ${formatLocal(plan.callbackAt, rules.timeZone)} (${rules.timeZone}).`);
  else if (outcome === "CALLBACK_REQUESTED" && analysis.callbackText) lines.push(`Callback (lead's words): ${analysis.callbackText}`);
  if (requirements) {
    for (const [field, value] of Object.entries(requirements.fill)) lines.push(`${REQUIREMENT_FIELD_LABELS[field as keyof typeof REQUIREMENT_FIELD_LABELS]}: ${describeValue(field as keyof typeof REQUIREMENT_FIELD_LABELS, value)} (filled)`);
    for (const item of requirements.suggestions) lines.push(`${REQUIREMENT_FIELD_LABELS[item.field]}: ${describeValue(item.field, item.field.startsWith("budget") ? Number(item.suggestedValue) : item.suggestedValue)} (differs from the lead, see suggestions)`);
    for (const [name, value] of requirements.extras) lines.push(`${name}: ${value}`);
  }
  if (analysis.summary) lines.push(`Summary: ${analysis.summary}`);
  plan.note = lines.join("\n").slice(0, 4000);
  return plan;
}
