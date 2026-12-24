import { z } from "zod";
import { TRIGGERS } from "../automations/definition";
import { actionLabel } from "../automations/describe";

/**
 * Workflow approvals on the phone (docs/WORKFLOW_APPROVALS.md), through the web's own endpoints.
 * The server says what this member may decide and checks it again with the decision; the phone
 * only shows the exact change and sends back the hash of what it showed.
 */

const profile = z.object({ displayName: z.string().nullish() }).nullish();
const membership = z.object({ email: z.string(), userProfile: profile }).nullish();

export const APPROVAL_STATUSES = ["PENDING", "APPROVED", "REJECTED", "EXPIRED", "CANCELLED", "EXECUTED"] as const;
export const APPROVAL_VIEWS = ["pending", "history"] as const;
export type ApprovalView = (typeof APPROVAL_VIEWS)[number];
/** Rows per request (server/approvals.ts); a full page means there may be more. */
export const APPROVAL_PAGE_SIZE = 50;

export const mobileApprovalSchema = z.object({
  id: z.string().min(1),
  status: z.enum(APPROVAL_STATUSES),
  actionType: z.string(),
  risk: z.string(),
  targetType: z.string().nullish(),
  targetId: z.string().nullish(),
  requestedAt: z.string(),
  expiresAt: z.string(),
  decidedAt: z.string().nullish(),
  decisionReason: z.string().nullish(),
  resultErrorCode: z.string().nullish(),
  snapshotHash: z.string().min(1),
  approvedActionSnapshot: z.string(),
  requestedBy: profile,
  approver: profile,
  lead: z.object({ id: z.string().min(1), fullName: z.string() }).nullish(),
  fromMembership: membership,
  toMembership: membership,
  workflow: z.object({ name: z.string() }),
  execution: z.object({ triggerType: z.string(), triggeringEvent: z.object({ triggerType: z.string() }).nullish() }),
  canDecide: z.boolean(),
  /** The workflow runs as this member. */
  selfApproval: z.boolean(),
});
export type MobileApproval = z.infer<typeof mobileApprovalSchema>;

/** GET /api/approvals */
export const mobileApprovalListSchema = z.object({ role: z.string(), approvals: z.array(mobileApprovalSchema) });
export type MobileApprovalList = z.infer<typeof mobileApprovalListSchema>;

export const APPROVAL_STATUS_LABELS: Record<MobileApproval["status"], string> = {
  PENDING: "Waiting", APPROVED: "Approved", EXECUTED: "Approved and applied", REJECTED: "Rejected", EXPIRED: "Expired", CANCELLED: "Cancelled",
};

/** Agents see and decide none; the server refuses them too. */
export const seesApprovals = (role: string) => role === "OWNER" || role === "ADMIN" || role === "MANAGER";

export const isReassignment = (approval: Pick<MobileApproval, "actionType">) => approval.actionType === "lead.reassign" || approval.actionType === "inbox.reassign";

/** Card titles: on this screen "needs approval" goes without saying. */
const ACTION_TITLES: Record<string, string> = { "lead.reassign": "Reassign Lead", "inbox.reassign": "Reassign Conversation", "approval.request": "Approval to Continue" };
export const approvalAction = ({ actionType }: Pick<MobileApproval, "actionType">) => ACTION_TITLES[actionType] ?? actionLabel(actionType as Parameters<typeof actionLabel>[0]);

export function approvalTrigger({ execution }: Pick<MobileApproval, "execution">): string {
  const trigger = execution.triggeringEvent?.triggerType ?? execution.triggerType;
  return TRIGGERS[trigger as keyof typeof TRIGGERS]?.label ?? trigger;
}

/** Who has the record now and who would get it; null when the step changes no record. */
export function approvalChange(approval: Pick<MobileApproval, "actionType" | "fromMembership" | "toMembership">): { from: string; to: string } | null {
  if (!isReassignment(approval)) return null;
  const name = (row: MobileApproval["toMembership"]) => (row ? row.userProfile?.displayName || row.email : "Unassigned");
  return { from: name(approval.fromMembership), to: name(approval.toMembership) };
}

/** Why the workflow asks, in the words of whoever wrote it. */
export function approvalReason({ approvedActionSnapshot }: Pick<MobileApproval, "approvedActionSnapshot">): string | null {
  try {
    const reason = (JSON.parse(approvedActionSnapshot) as { action?: { reason?: unknown } } | null)?.action?.reason;
    return typeof reason === "string" && reason.trim() ? reason.trim() : null;
  } catch { return null; }
}

/** What came of a decided request beyond its status; null when the status says it all. */
export function approvalResult({ resultErrorCode }: Pick<MobileApproval, "resultErrorCode">): string | null {
  if (!resultErrorCode) return null;
  if (resultErrorCode === "TARGET_CHANGED" || resultErrorCode === "AUTOMATION_TARGET_CHANGED") return "The record changed first, so nothing was applied.";
  if (resultErrorCode === "APPROVAL_EXPIRED") return "Nobody decided in time.";
  if (resultErrorCode === "DISTRIBUTION_AGENT_UNAVAILABLE") return "The change was not applied: only an active agent can be given a lead.";
  return "The change could not be applied.";
}

/** Why there are no buttons on a waiting request. */
export function approvalBlocked(approval: Pick<MobileApproval, "status" | "canDecide" | "selfApproval" | "expiresAt">, now: Date): string | null {
  if (approval.status !== "PENDING" || approval.canDecide) return null;
  if (Date.parse(approval.expiresAt) <= now.getTime()) return "This request has expired.";
  return approval.selfApproval ? "This workflow runs as you, so another owner or administrator must decide." : "Only owners and administrators can decide this.";
}

export const APPROVAL_REASON_MIN = 3;
export const APPROVAL_REASON_MAX = 500;
export const canReject = (reason: string) => reason.trim().length >= APPROVAL_REASON_MIN;

/** The body of POST /api/approvals/[id]/decide, with the hash of the change the member was shown. */
export function approvalDecision(decision: "APPROVED" | "REJECTED", snapshotHash: string, reason = "") {
  return { decision, reason: reason.trim(), snapshotHash };
}
