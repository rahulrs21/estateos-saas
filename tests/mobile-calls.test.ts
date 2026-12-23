import assert from "node:assert/strict";
import { test } from "node:test";
import { callLogRequest, callMinutes, callTypesFor, loggedCallSchema, mobileCallHistorySchema, numberChoice, type CallDraft } from "../src/modules/mobile/calls";
import { CALL_DIRECTIONS, CALL_OUTCOMES, MANUAL_CALL_STATUSES } from "../src/modules/communications/model";
import { logCallSchema } from "../src/modules/communications/call-input";

const leadId = "33333333-3333-4333-8333-333333333333";
const requestId = "44444444-4444-4444-8444-444444444444";
const draft = (overrides: Partial<CallDraft> = {}): CallDraft => ({
  direction: "OUTBOUND", callType: "FOLLOW_UP", callStatus: "COMPLETED", outcome: "INTERESTED", startedAt: new Date(Date.now() - 600_000).toISOString(),
  minutes: "4", notes: " Wants a viewing. ", number: "PRIMARY", followUpAt: new Date(Date.now() + 86_400_000).toISOString(), ...overrides,
});

test("every call the phone's form can describe is one the server accepts", () => {
  for (const kind of ["LEAD", "CONTACT"] as const) for (const direction of CALL_DIRECTIONS) for (const callType of callTypesFor(direction))
    for (const callStatus of MANUAL_CALL_STATUSES) for (const outcome of [null, ...CALL_OUTCOMES]) {
      const parsed = logCallSchema.safeParse(callLogRequest({ kind, id: leadId }, requestId, draft({ direction, callType, callStatus, outcome })));
      assert.ok(parsed.success, JSON.stringify([kind, direction, callType, callStatus, outcome, parsed.error?.issues]));
    }
});

test("only an answered call carries an outcome and a length, and only a lead a follow-up", () => {
  const answered = callLogRequest({ kind: "LEAD", id: leadId }, requestId, draft());
  assert.equal(answered.outcome, "INTERESTED");
  assert.equal(answered.durationSeconds, 240);
  assert.equal(answered.notes, "Wants a viewing.");
  assert.equal(answered.followUpRequired, true);
  const missed = callLogRequest({ kind: "CONTACT", id: leadId }, requestId, draft({ callStatus: "NO_ANSWER" }));
  assert.deepEqual([missed.outcome, missed.durationSeconds, missed.followUpAt, missed.followUpRequired], [null, 0, null, false]);
  assert.ok(!("leadId" in missed) && "contactId" in missed);
});

test("an incoming call is never marketing", () => {
  assert.ok(!callTypesFor("INBOUND").includes("MARKETING"));
  assert.ok(!callTypesFor("OUTBOUND").includes("INBOUND_ENQUIRY"));
});

test("minutes are whole and up to four hours", () => {
  assert.deepEqual(["", " 5 ", "240", "241", "2.5", "-1", "abc"].map(callMinutes), [0, 5, 240, null, null, null, null]);
});

test("the dialled number is matched to the one on record, however it was written", () => {
  const history = mobileCallHistorySchema.parse({
    subject: { kind: "LEAD", id: leadId, name: "Huda", archived: false }, numbersNeedingUpdate: 0, calls: [], total: 0,
    numbers: [
      { choice: "PRIMARY", number: "+971 50 123 4567", doNotCall: false, noMarketing: false },
      { choice: "ALTERNATE", number: "+971 55 765 4321", doNotCall: true, noMarketing: false },
    ],
  });
  assert.equal(numberChoice(history, "050 123 4567")?.choice, "PRIMARY");
  assert.equal(numberChoice(history, "+971557654321")?.doNotCall, true);
  assert.equal(numberChoice(history, null)?.choice, "PRIMARY");
  assert.equal(numberChoice(undefined, "050"), null);
});

test("the app reads what the server answers after a call is logged", () => {
  const answer = loggedCallSchema.parse({ call: { id: requestId }, duplicate: false, issues: [{ code: "OUTSIDE_HOURS", message: "Outside calling hours." }], followUp: { scheduled: false, error: "No." } });
  assert.equal(answer.issues.length, 1);
});
