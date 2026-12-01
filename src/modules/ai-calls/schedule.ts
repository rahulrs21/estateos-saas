import { localMoment, type CommunicationRules } from "../communications/compliance";
import { AI_CALL_LIMITS } from "./model";

/*
 * When an AI call may happen. Until legal review says otherwise, AI calls keep
 * to the stricter of the company's calling hours and its marketing hours
 * (09:00-18:00 by default), in the company's timezone.
 */

type HoursRules = Pick<CommunicationRules, "timeZone" | "callingWindowStart" | "callingWindowEnd" | "marketingWindowStart" | "marketingWindowEnd">;

export function aiCallWindow(rules: HoursRules) {
  const start = rules.callingWindowStart > rules.marketingWindowStart ? rules.callingWindowStart : rules.marketingWindowStart;
  const end = rules.callingWindowEnd < rules.marketingWindowEnd ? rules.callingWindowEnd : rules.marketingWindowEnd;
  return {start, end};
}

export function isWithinAiCallHours(at: Date, rules: HoursRules) {
  const {start, end} = aiCallWindow(rules);
  if (start >= end) return false;
  const {time} = localMoment(at, rules.timeZone);
  return time >= start && time < end;
}

const STEP_MS = 5 * 60 * 1000;
const SEARCH_LIMIT_MS = 8 * 24 * 60 * 60 * 1000;

/**
 * The first moment at or after `from` inside the AI calling hours (5-minute steps,
 * so timezones and daylight saving need no special cases). Null when the window is empty.
 */
export function nextAiCallTime(from: Date, rules: HoursRules): Date | null {
  if (isWithinAiCallHours(from, rules)) return from;
  const {start, end} = aiCallWindow(rules);
  if (start >= end) return null;
  let at = Math.ceil(from.getTime() / STEP_MS) * STEP_MS;
  const limit = from.getTime() + SEARCH_LIMIT_MS;
  for (; at <= limit; at += STEP_MS) if (isWithinAiCallHours(new Date(at), rules)) return new Date(at);
  return null;
}

/** When the AI may first call a lead: its creation plus the company's delay, moved into calling hours. */
export function firstAttemptDue(leadCreatedAt: Date, delayMinutes: number, rules: HoursRules) {
  return nextAiCallTime(new Date(leadCreatedAt.getTime() + delayMinutes * 60_000), rules);
}

/** A lead older than the limit is never called (a stale enquiry deserves a person, not an AI). */
export function isTooOld(leadCreatedAt: Date, now: Date) {
  return now.getTime() - leadCreatedAt.getTime() > AI_CALL_LIMITS.maxLeadAgeHours * 60 * 60 * 1000;
}

export type CallbackCheck = {ok: true; at: Date} | {ok: false; reason: "PAST" | "TOO_FAR" | "OUTSIDE_HOURS" | "INVALID"};

/** A callback time the lead asked for: in the future, within 30 days and inside the company's calling hours. */
export function checkCallbackTime(value: string | null | undefined, now: Date, rules: Pick<CommunicationRules, "timeZone" | "callingWindowStart" | "callingWindowEnd">): CallbackCheck {
  if (!value) return {ok: false, reason: "INVALID"};
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return {ok: false, reason: "INVALID"};
  if (at.getTime() <= now.getTime()) return {ok: false, reason: "PAST"};
  if (at.getTime() - now.getTime() > AI_CALL_LIMITS.callbackMaxDays * 24 * 60 * 60 * 1000) return {ok: false, reason: "TOO_FAR"};
  const {time} = localMoment(at, rules.timeZone);
  if (time < rules.callingWindowStart || time >= rules.callingWindowEnd) return {ok: false, reason: "OUTSIDE_HOURS"};
  return {ok: true, at};
}
