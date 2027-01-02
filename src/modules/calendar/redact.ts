import type { CalendarPeriodData } from "@dataconnect/admin-generated-calendar";
import { canonicalUuid } from "../organizations/server/identifiers";
import { asBusy, MINUTE, viewingMinutes, type CalendarEntry } from "./model";

/*
 * What one person may see of the calendars they chose (docs/CALENDAR_PLAN.md, "Who can do what"). Pure, so the rules are tested
 * without a server. Owners and administrators see their colleagues' appointments; everyone else sees only that the time is taken.
 * Two things stay private from owners too: the title of someone's own busy time, and a team video call they are not part of.
 */
export interface Viewer { membershipId: string; uid: string; role: "OWNER" | "ADMIN" | "MANAGER" | "AGENT" }

const time = (value: string) => Date.parse(value);
type Property = CalendarPeriodData["viewings"][number]["property"];
export const propertyLabel = (property: Pick<Property, "propertyReference" | "community" | "project">) =>
  [property.propertyReference, property.project?.projectName || property.community].filter(Boolean).join(", ");

export function visibleEntries(viewer: Viewer, people: readonly string[], data: Pick<CalendarPeriodData, "viewings" | "meetings" | "videoCalls" | "ownBlocks" | "busyBlocks">): CalendarEntry[] {
  const administers = viewer.role === "OWNER" || viewer.role === "ADMIN", shown = new Set(people), entries: CalendarEntry[] = [];
  let busy = 0;
  /** Adds an appointment to each person it belongs to: in full, or as a busy time. */
  const add = (memberIds: readonly string[], open: (memberId: string) => boolean, entry: Omit<CalendarEntry, "memberId">) => {
    for (const memberId of new Set(memberIds)) {
      if (!shown.has(memberId)) continue;
      entries.push(open(memberId) ? { ...entry, id: `${entry.id}-${memberId}`, memberId } : asBusy({ memberId, start: entry.start, end: entry.end }, ++busy));
    }
  };
  const ownOrAdministered = (memberId: string) => administers || memberId === viewer.membershipId;

  for (const row of data.viewings) {
    if (!row.assignedMembershipId) continue;
    const start = time(row.scheduledAt), minutes = viewingMinutes(row.durationMinutes);
    // An agent whose lead or property went to a colleague keeps the appointment, without the details they can no longer open.
    const lead = administers || row.lead.assignedMembership?.userProfileUid === viewer.uid, property = administers || row.property.assignedMembership?.userProfileUid === viewer.uid;
    const label = property ? propertyLabel(row.property) : "", leadId = lead ? canonicalUuid(row.leadId) : null;
    add([canonicalUuid(row.assignedMembershipId)], ownOrAdministered, {
      id: `viewing-${canonicalUuid(row.id)}`, kind: "VIEWING", start, end: start + minutes * MINUTE, title: lead ? row.lead.fullName : "Viewing", detail: label || "This property is with a colleague now",
      ...(leadId ? { href: `/leads/${leadId}#lead-viewings` } : {}), ...(row.status === "COMPLETED" ? { done: true } : {}),
      viewing: { id: canonicalUuid(row.id), leadId, updatedAt: row.updatedAt, minutes, confirmation: row.customerConfirmation, property: label, propertyId: property ? canonicalUuid(row.propertyId) : null,
        // Only for someone who sees both the client and the property.
        notes: lead && property ? row.viewingNotes?.trim() || null : null,
        movable: row.status === "SCHEDULED" && lead && property && viewer.role !== "MANAGER" },
    });
  }
  for (const row of data.meetings) {
    const client = row.lead?.fullName ?? row.contact?.fullName;
    add([row.organizerMembershipId, ...row.attendees.map(attendee => attendee.membershipId)].map(canonicalUuid), ownOrAdministered, {
      id: `meeting-${canonicalUuid(row.id)}`, kind: "MEETING", start: time(row.startsAt), end: time(row.endsAt), title: row.title, ...(client ? { detail: `With ${client}` } : {}),
      href: `/communications/meetings/${canonicalUuid(row.id)}`, ...(row.status === "COMPLETED" ? { done: true } : {}),
    });
  }
  for (const row of data.videoCalls) {
    const members = [row.hostMembershipId, ...row.invitees.map(invitee => invitee.membershipId)].map(canonicalUuid), client = row.lead?.fullName ?? row.contact?.fullName;
    const open = row.kind === "CLIENT" || members.includes(viewer.membershipId);
    add(members, memberId => ownOrAdministered(memberId) && open, {
      id: `call-${canonicalUuid(row.id)}`, kind: "VIDEO_CALL", start: time(row.startsAt), end: time(row.startsAt) + row.durationMinutes * MINUTE, title: row.title, ...(client ? { detail: `With ${client}` } : {}),
      href: `/video/${canonicalUuid(row.id)}`, ...(row.status === "ENDED" ? { done: true } : {}),
    });
  }
  for (const row of data.ownBlocks) add([viewer.membershipId], () => true, { id: `block-${canonicalUuid(row.id)}`, kind: "BLOCK", start: time(row.startsAt), end: time(row.endsAt), title: row.title || "Busy", blockId: canonicalUuid(row.id) });
  for (const row of data.busyBlocks) add([canonicalUuid(row.membershipId)], () => false, { id: "", kind: "BUSY", start: time(row.startsAt), end: time(row.endsAt), title: "" });
  return entries.sort((a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id));
}
