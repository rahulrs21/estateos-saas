import "server-only";

import { formatDubaiTime } from "@/modules/leads/format-date";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { REMINDER_LEAD_MS } from "../model";
import { propertyLabel } from "../redact";
import { asServer, sdk } from "./data";

const BATCH = 50;

/**
 * Tells agents of the viewings that start within the hour, from the worker's every-minute tick. Each viewing is marked in the
 * same transaction that writes the notification, so two workers never remind twice. A viewing booked less than an hour
 * ahead is announced at the next tick. Phones receive it through the usual push round.
 */
export async function remindViewingAgents(now = Date.now()) {
  const { viewings } = await asServer("ViewingsToRemind", dc => sdk.viewingsToRemind(dc, { from: new Date(now).toISOString(), to: new Date(now + REMINDER_LEAD_MS).toISOString(), limit: BATCH }));
  let sent = 0, failed = 0;
  for (const viewing of viewings) {
    const membership = viewing.assignedMembership, uid = membership?.userProfileUid;
    if (!viewing.assignedMembershipId || !membership || !uid) continue;
    const assignee = canonicalUuid(viewing.assignedMembershipId);
    // The client is named only to someone who can still open the lead.
    const opensLead = membership.role === "OWNER" || membership.role === "ADMIN" || (viewing.lead.assignedMembershipId != null && canonicalUuid(viewing.lead.assignedMembershipId) === assignee);
    try {
      await asServer("RemindViewingAgent", dc => sdk.remindViewingAgent(dc, {
        organizationId: viewing.organizationId, viewingId: viewing.id, scheduledAt: viewing.scheduledAt, membershipId: assignee, actorUid: uid, leadId: opensLead ? viewing.leadId : null,
        title: `Viewing at ${formatDubaiTime(viewing.scheduledAt)}`, body: [opensLead ? viewing.lead.fullName : "", propertyLabel(viewing.property)].filter(Boolean).join(" · ").slice(0, 500),
      }));
      sent++;
    } catch (error) {
      // Moved, cancelled or already announced since it was read: nothing to do. Anything else is tried again next minute.
      if (error instanceof WorkspaceError && error.status === 409) continue;
      failed++;
    }
  }
  if (failed) console.error(JSON.stringify({ event: "calendar.reminders_unsent", count: failed }));
  return { sent, failed };
}
