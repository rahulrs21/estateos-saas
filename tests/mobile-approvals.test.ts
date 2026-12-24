import assert from "node:assert/strict";
import test from "node:test";
import {
  approvalAction, approvalBlocked, approvalChange, approvalDecision, approvalReason, approvalResult, approvalTrigger, canReject, mobileApprovalListSchema, seesApprovals,
} from "../src/modules/mobile/approvals";

const hash = "b".repeat(64);
/** A row as GET /api/approvals answers it, with fields the phone does not read. */
const row = {
  id: "44444444444444448444444444444444", status: "PENDING", actionId: "step-1", actionType: "lead.reassign", risk: "MEDIUM", targetType: "LEAD", targetId: "33333333333343338333333333333333",
  requestedAt: "2026-12-24T06:00:00.000Z", expiresAt: "2026-12-25T06:00:00.000Z", decidedAt: null, decisionReason: null, resultStatus: null, resultErrorCode: null, snapshotHash: hash,
  approvedActionSnapshot: JSON.stringify({ round: 1, action: { type: "lead.reassign", reason: " No contact for 3 days " } }), requestedByUid: "u1", requestedBy: { displayName: "Rahul" }, approverUid: null, approver: null,
  lead: { id: "33333333333343338333333333333333", fullName: "Huda", status: "NEW" }, fromMembership: null, toMembership: { id: "m2", email: "sara@example.com", userProfile: null },
  workflow: { id: "w1", name: "Idle leads" }, execution: { id: "e1", triggerType: "lead.created", workflowVersion: { versionNumber: 2 }, triggeringEvent: { triggerType: "lead.unassigned", origin: "CRM", createdAt: "2026-12-24T06:00:00.000Z" } },
  canDecide: true, selfApproval: false,
};
const parse = (overrides = {}) => mobileApprovalListSchema.parse({ role: "OWNER", view: "pending", approvals: [{ ...row, ...overrides }] }).approvals[0]!;

test("reads the web's answer and describes the exact change", () => {
  const approval = parse();
  assert.deepEqual(approvalChange(approval), { from: "Unassigned", to: "sara@example.com" });
  assert.equal(approvalReason(approval), "No contact for 3 days");
  assert.equal(approvalTrigger(approval), "Lead moved to the unassigned queue");
  assert.equal(approvalAction(approval), "Reassign Lead");
  assert.equal(approvalAction({ actionType: "lead.activity" }), "Add a note to the lead", "a step added later keeps the web's name");
  assert.equal(approvalChange(parse({ actionType: "approval.request" })), null, "a step that only waits changes no record");
  assert.equal(approvalReason(parse({ approvedActionSnapshot: "{cut" })), null);
});

test("agents see no approvals; an unknown role does not either", () => {
  assert.deepEqual(["OWNER", "ADMIN", "MANAGER", "AGENT", "OTHER"].map(seesApprovals), [true, true, true, false, false]);
});

test("says why a waiting request cannot be decided", () => {
  const now = new Date("2026-12-24T08:00:00.000Z");
  assert.equal(approvalBlocked(parse(), now), null);
  assert.match(approvalBlocked(parse({ canDecide: false }), now)!, /Only owners/);
  assert.match(approvalBlocked(parse({ canDecide: false, selfApproval: true }), now)!, /runs as you/);
  assert.match(approvalBlocked(parse({ canDecide: false, selfApproval: true }), new Date("2026-12-26T00:00:00.000Z"))!, /expired/);
  assert.equal(approvalBlocked(parse({ status: "REJECTED", canDecide: false }), now), null);
});

test("a decision carries only the choice, the reason and the hash of what was shown", () => {
  assert.deepEqual(approvalDecision("APPROVED", hash), { decision: "APPROVED", reason: "", snapshotHash: hash });
  assert.deepEqual(approvalDecision("REJECTED", hash, " Too soon "), { decision: "REJECTED", reason: "Too soon", snapshotHash: hash });
  assert.equal(canReject("  a "), false);
  assert.equal(canReject("Too"), true);
});

test("explains a request that ended without its change", () => {
  assert.equal(approvalResult({ resultErrorCode: null }), null);
  assert.match(approvalResult({ resultErrorCode: "TARGET_CHANGED" })!, /changed first/);
  assert.match(approvalResult({ resultErrorCode: "APPROVAL_EXPIRED" })!, /in time/);
  assert.match(approvalResult({ resultErrorCode: "DISTRIBUTION_AGENT_UNAVAILABLE" })!, /only an active agent/);
  assert.match(approvalResult({ resultErrorCode: "SOMETHING_ELSE" })!, /could not be applied/);
});
