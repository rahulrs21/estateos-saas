import { DEAL_STAGE_LABELS, type DealStage } from "../deals/model";
import { AI_CALL_OUTCOME_LABELS, AI_CALL_SKIP_MESSAGES, type AiCallOutcome, type AiCallSkipReason } from "../ai-calls/model";
import { lengthLabel } from "../calendar/model";
import { CALL_DIRECTION_LABELS, CALL_OUTCOME_LABELS, CALL_STATUS_LABELS, type CallDirection, type CallOutcome, type CallStatus } from "../communications/model";
import { formatLeadDate } from "./format-date";
import { leadStatusLabels } from "./status";
import type { LeadActivity, LeadAssignee } from "./types";

/** The heading of each lead timeline entry, on the web and in the mobile app. */
export const leadActivityLabels: Record<string, string> = {
  WEBSITE_LEAD_CAPTURED: "Website enquiry received",
  AD_LEAD_CAPTURED: "Meta ad lead received",
  API_LEAD_CAPTURED: "Lead received from a connected app",
  LEAD_CREATED: "Lead created", LEAD_UPDATED: "Lead details updated", LEAD_ARCHIVED: "Lead archived",
  LEAD_NOTE_ADDED: "Note added", LEAD_STATUS_CHANGED: "Pipeline changed", LEAD_ASSIGNED: "Assignment changed",
  FOLLOW_UP_SCHEDULED: "Follow-up scheduled", FOLLOW_UP_COMPLETED: "Follow-up completed",
  LEAD_PROPERTY_INTEREST_CHANGED: "Property shortlist updated", LEAD_PRIMARY_INTEREST_CHANGED: "Interested inventory updated",
  LEAD_PROPERTY_VIEWING_SCHEDULED: "Property viewing scheduled", LEAD_PROPERTY_VIEWING_UPDATED: "Property viewing updated",
  LEAD_VIEWING_REQUEST_CHANGED: "Viewing request",
  CALL_LOGGED: "Call logged", CALL_UPDATED: "Call updated", CALL_STARTED: "Call started",
  AI_CALL_STARTED: "AI call started", AI_CALL_COMPLETED: "AI call finished", AI_CALL_SKIPPED: "AI call not placed",
  LEAD_REQUIREMENT_SUGGESTION_DECIDED: "AI call suggestion reviewed", LEAD_RESPONSE_MARKED: "Marked as being handled",
  LEAD_QUALIFICATION_UPDATED: "Qualification updated", INBOX_LINKED: "Conversation linked",
  AUTOMATION_EXECUTION_CHANGED: "Note added by a workflow", MEETING_SCHEDULED: "Meeting scheduled", MEETING_COMPLETED: "Meeting completed",
  VIDEO_CALL_CREATED: "Video call created", VIDEO_CALL_STARTED: "Video call started", VIDEO_CALL_ENDED: "Video call ended",
  DEAL_CREATED: "Deal created", DEAL_UPDATED: "Deal updated", DEAL_STAGE_CHANGED: "Deal moved", DEAL_WON: "Deal won", DEAL_LOST: "Deal fell through", DEAL_REOPENED: "Deal reopened",
  // Kept in the audit log only, which agents cannot read; named here so no kind is without a label.
  DEAL_FEE_CHANGED: "Commission changed", COMMISSION_SETTINGS_CHANGED: "Commission settings changed",
  DEAL_DOCUMENT_CHANGED: "Deal document changed", DEAL_DOCUMENT_OPENED: "Identity document opened",
};

export const leadActivityLabel = (kind: string) => leadActivityLabels[kind] || "Lead activity";

/** What happened with a booking link (docs/CALENDAR_PLAN.md, "10B"). */
const BOOKING_STEPS: Record<string, { text: string; byClient?: boolean }> = {
  LINK_CREATED: { text: "Booking link created" }, OFFERED: { text: "Another time offered" }, DECLINED: { text: "Request declined" },
  REQUESTED: { text: "Asked for a viewing", byClient: true }, WITHDRAWN: { text: "Took back the request", byClient: true }, VIEWING_CANCELLED: { text: "Cancelled the viewing", byClient: true },
};

/** Who an entry is from: the capture channel for automatic entries, otherwise the member. */
export function leadActivityActor(activity: Pick<LeadActivity, "kind" | "actor"> & { metadata?: unknown }) {
  const metadata = typeof activity.metadata === "object" && activity.metadata !== null ? activity.metadata as Record<string, unknown> : {};
  // A client has no account, so the database names their agent; the step says who really did it.
  if (metadata.byClient === true || (activity.kind === "LEAD_VIEWING_REQUEST_CHANGED" && BOOKING_STEPS[String(metadata.step)]?.byClient)) return "The client, through the booking link";
  if (activity.kind === "WEBSITE_LEAD_CAPTURED") return "From the website form";
  if (activity.kind === "AD_LEAD_CAPTURED") return "From a Facebook or Instagram lead ad";
  if (activity.kind === "API_LEAD_CAPTURED") return "From a connected app";
  if (activity.kind === "AI_CALL_STARTED" || activity.kind === "AI_CALL_COMPLETED" || activity.kind === "AI_CALL_SKIPPED") return "AI calling";
  return activity.actor?.displayName || "Company member";
}

/** A one-line explanation of an entry, built only from fields EstateOS recorded; null when there is nothing to add. */
export function leadActivityDescription(activity: Pick<LeadActivity, "kind" | "metadata">, assignees: readonly LeadAssignee[]) {
  const metadata = typeof activity.metadata === "object" && activity.metadata !== null ? activity.metadata as Record<string, unknown> : {};
  if (activity.kind === "LEAD_STATUS_CHANGED" && typeof metadata.status === "string" && metadata.status in leadStatusLabels) return `Moved to ${leadStatusLabels[metadata.status as keyof typeof leadStatusLabels].toLowerCase()}.`;
  if (activity.kind === "LEAD_ASSIGNED") {
    if (metadata.assignedMembershipId === null) return "The lead is now unassigned.";
    const member = assignees.find(entry => entry.id === metadata.assignedMembershipId);
    if (member) return `Assigned to ${member.userProfile?.displayName || member.email}.`;
  }
  if (activity.kind === "FOLLOW_UP_SCHEDULED" && typeof metadata.followUpAt === "string") return `Scheduled for ${formatLeadDate(metadata.followUpAt, true)} (Dubai time).`;
  if (activity.kind === "CALL_LOGGED" && typeof metadata.callStatus === "string") {
    const direction = CALL_DIRECTION_LABELS[metadata.direction as CallDirection] ?? "Call";
    const outcome = typeof metadata.outcome === "string" ? CALL_OUTCOME_LABELS[metadata.outcome as CallOutcome] : null;
    return [`${direction} call`, CALL_STATUS_LABELS[metadata.callStatus as CallStatus]?.toLowerCase(), outcome?.toLowerCase()].filter(Boolean).join(", ") + ". Details are in Calls.";
  }
  if (activity.kind === "AD_LEAD_CAPTURED") {
    const platform = metadata.platform === "instagram" ? "Instagram" : metadata.platform === "facebook" ? "Facebook" : null;
    const form = typeof metadata.formName === "string" && metadata.formName.trim() ? metadata.formName.trim().slice(0, 200) : null;
    if (platform || form) return [platform && `Submitted on ${platform}`, form && `form ${form}`].filter(Boolean).join(", ") + ". The answers are in Lead ad enquiry.";
  }
  if (activity.kind === "API_LEAD_CAPTURED") {
    const name = (value: unknown) => typeof value === "string" && value.trim() ? value.trim().slice(0, 120) : null;
    const app = name(metadata.app), source = name(metadata.source);
    if (app) return source && source !== app ? `Sent by ${app}, source ${source}.` : `Sent by ${app}.`;
  }
  if (activity.kind.startsWith("DEAL_") && typeof metadata.reference === "string") {
    const stage = activity.kind === "DEAL_STAGE_CHANGED" ? DEAL_STAGE_LABELS[metadata.to as DealStage] : undefined;
    return `${metadata.reference}${stage ? `, now at ${stage}` : ""}. Details are in Deals.`;
  }
  if (activity.kind === "LEAD_PROPERTY_VIEWING_UPDATED" && typeof metadata.previousScheduledAt === "string" && typeof metadata.scheduledAt === "string") {
    return Date.parse(metadata.previousScheduledAt) === Date.parse(metadata.scheduledAt) && typeof metadata.durationMinutes === "number" ? `It now lasts ${lengthLabel(metadata.durationMinutes)}.`
      : `Moved from ${formatLeadDate(metadata.previousScheduledAt, true)} to ${formatLeadDate(metadata.scheduledAt, true)} (Dubai time).`;
  }
  if (activity.kind === "LEAD_VIEWING_REQUEST_CHANGED") {
    const step = BOOKING_STEPS[String(metadata.step)];
    return step ? `${step.text}${typeof metadata.startsAt === "string" ? ` for ${formatLeadDate(metadata.startsAt, true)} (Dubai time)` : ""}.` : null;
  }
  if (activity.kind === "LEAD_PROPERTY_VIEWING_SCHEDULED" && typeof metadata.scheduledAt === "string") return `For ${formatLeadDate(metadata.scheduledAt, true)} (Dubai time).`;
  if (activity.kind === "AI_CALL_SKIPPED") return AI_CALL_SKIP_MESSAGES[metadata.reason as AiCallSkipReason] ?? null;
  if (activity.kind === "AI_CALL_COMPLETED" && typeof metadata.outcome === "string" && metadata.outcome in AI_CALL_OUTCOME_LABELS) return `${AI_CALL_OUTCOME_LABELS[metadata.outcome as AiCallOutcome]}.`;
  if (activity.kind === "LEAD_REQUIREMENT_SUGGESTION_DECIDED" && typeof metadata.accepted === "boolean") return metadata.accepted ? "The suggested detail was accepted." : "The suggested detail was dismissed.";
  if (activity.kind === "VIDEO_CALL_ENDED" && typeof metadata.minutes === "number") return metadata.minutes < 1 ? "It lasted less than a minute." : `It lasted ${metadata.minutes} ${metadata.minutes === 1 ? "minute" : "minutes"}.`;
  if (activity.kind === "CALL_UPDATED" && typeof metadata.outcome === "string") return `Outcome recorded: ${CALL_OUTCOME_LABELS[metadata.outcome as CallOutcome]?.toLowerCase() ?? "updated"}.`;
  return null;
}
