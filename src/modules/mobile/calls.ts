import { z } from "zod";

import { CALL_DIRECTIONS, CALL_OUTCOMES, CALL_STATUSES, CALL_TYPES, type CallDirection, type CallOutcome, type CallType, type ManualCallStatus } from "../communications/model";

/**
 * Calls on the phone (docs/COMMUNICATION_HUB.md#calls): the history of a lead or contact, and
 * logging a call the member just made from the phone's own dialer. The app uses the web's own
 * endpoints (/api/communications/...), so who may see or log a call, the company's calling rules
 * and the do-not-call list stay the server's; these schemas keep only what the phone shows.
 */

const text = z.string().nullable();

export const mobileCallSchema = z.object({
  id: z.string().min(1),
  direction: z.enum(CALL_DIRECTIONS),
  callStatus: z.enum(CALL_STATUSES),
  outcome: z.enum(CALL_OUTCOMES).nullable(),
  startedAt: z.string(),
  durationSeconds: z.number().nonnegative(),
  notes: text,
  followUpRequired: z.boolean(),
  followUp: z.object({ title: z.string(), dueAt: z.string(), status: z.string() }).nullable(),
  agent: z.string(),
  answered: z.boolean(),
});
export type MobileCall = z.infer<typeof mobileCallSchema>;

/** GET /api/communications/leads/[leadId]/calls (and contacts/[contactId]/calls): newest first. */
export const mobileCallHistorySchema = z.object({
  subject: z.object({ name: z.string(), archived: z.boolean() }),
  /** The numbers on record, in international form, and whether each may be called. */
  numbers: z.array(z.object({ choice: z.enum(["PRIMARY", "ALTERNATE"]), number: text, doNotCall: z.boolean(), noMarketing: z.boolean() })),
  calls: z.array(mobileCallSchema),
  total: z.number().int().nonnegative(),
});
export type MobileCallHistory = z.infer<typeof mobileCallHistorySchema>;

/** POST /api/communications/calls: what the member should know after the call was saved. */
export const loggedCallSchema = z.object({
  duplicate: z.boolean(),
  /** Company calling rules this call breaks; it is saved all the same, as on the web. */
  issues: z.array(z.object({ code: z.string(), message: z.string() })),
  followUp: z.object({ scheduled: z.boolean(), error: text }),
});
export type LoggedCall = z.infer<typeof loggedCallSchema>;

export type CallSubject = { kind: "LEAD" | "CONTACT"; id: string };

export interface CallDraft {
  direction: CallDirection;
  callType: CallType;
  callStatus: ManualCallStatus;
  outcome: CallOutcome | null;
  startedAt: string;
  /** Whole minutes as typed; empty when the member does not say. */
  minutes: string;
  notes: string;
  number: "PRIMARY" | "ALTERNATE";
  /** Leads only. */
  followUpAt: string | null;
}

/** Why calls are made: an incoming call is an enquiry or service, never marketing (the server's rule). */
export const callTypesFor = (direction: CallDirection): CallType[] => CALL_TYPES.filter(type => (direction === "OUTBOUND" ? type !== "INBOUND_ENQUIRY" : type !== "MARKETING"));

export const MAX_CALL_MINUTES = 240;

/** The minutes typed, or null when they are not a whole number up to four hours. */
export function callMinutes(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  return /^\d{1,3}$/.test(trimmed) && Number(trimmed) <= MAX_CALL_MINUTES ? Number(trimmed) : null;
}

/**
 * The request the web's form also sends. What only an answered call can have (an outcome, a
 * length) is left out of the others, so changing one's mind in the form never makes a refusal.
 */
export function callLogRequest(subject: CallSubject, requestId: string, draft: CallDraft) {
  const answered = draft.callStatus === "COMPLETED";
  const followUpAt = subject.kind === "LEAD" ? draft.followUpAt : null;
  return {
    requestId,
    ...(subject.kind === "LEAD" ? { leadId: subject.id } : { contactId: subject.id }),
    direction: draft.direction,
    callType: draft.callType,
    callStatus: draft.callStatus,
    outcome: answered ? draft.outcome : null,
    startedAt: draft.startedAt,
    durationSeconds: answered ? (callMinutes(draft.minutes) ?? 0) * 60 : 0,
    notes: draft.notes.trim() || null,
    number: draft.number,
    followUpRequired: Boolean(followUpAt),
    followUpAt,
  };
}

const digits = (value: string | null | undefined) => value?.replace(/\D/g, "").replace(/^0+/, "") ?? "";

/** Which number on record a dialled number is; the main one when it cannot be told. */
export function numberChoice(history: MobileCallHistory | undefined, dialled: string | null | undefined) {
  const wanted = digits(dialled);
  const match = wanted ? history?.numbers.find(item => { const known = digits(item.number); return known !== "" && (known.endsWith(wanted) || wanted.endsWith(known)); }) : undefined;
  return match ?? history?.numbers[0] ?? null;
}
