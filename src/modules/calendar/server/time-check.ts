import "server-only";

import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { CLASH_CODE, MINUTE, outsideHours, overlaps, timeWarning } from "../model";
import { busyTimes, NONE } from "./busy";
import { asServer, isAdministrator, sdk, type Context } from "./data";

/**
 * Warns once about a time outside the agent's working hours, with a clash in the same message. Inside working hours it says nothing:
 * the mutation that saves the viewing checks clashes itself. Someone who may not book this gets no answer here either; the mutation refuses them.
 */
export async function warnOutsideHours(context: Context, input: { leadId: string; startsAt: string; minutes: number } & ({ propertyId: string; membershipId: string } | { viewingId: string })) {
  const viewingId = "viewingId" in input ? input.viewingId : NONE;
  const allowed = await asServer("ViewingTimeAccess", dc => sdk.viewingTimeAccess(dc, {
    organizationId: context.organizationId, actorUid: context.request.user.uid, leadId: input.leadId, viewingId, propertyId: "propertyId" in input ? input.propertyId : NONE,
  }));
  const propertyId = allowed.viewing?.propertyId ?? allowed.property?.id, membershipId = "membershipId" in input ? input.membershipId : allowed.viewing?.assignedMembershipId;
  if (!allowed.lead || !propertyId || !membershipId) return;
  // An agent books only for themselves; a viewing they move may belong to a colleague, whose hours then count.
  if ("membershipId" in input && !isAdministrator(context) && canonicalUuid(membershipId) !== canonicalUuid(context.membership.id)) return;
  const start = Date.parse(input.startsAt), span = { start, end: start + input.minutes * MINUTE }, who = { organizationId: context.organizationId, id: NONE, viewingId };
  const agent = await busyTimes({ ...who, membershipId, propertyId: NONE }, span.start, span.end), outside = outsideHours(agent.week, start, input.minutes);
  if (!outside) return;
  const property = await busyTimes({ ...who, membershipId: NONE, propertyId }, span.start, span.end), taken = (rows: typeof agent.booked) => rows.some(row => overlaps(row, span));
  throw new WorkspaceError(CLASH_CODE, 409, timeWarning(taken(agent.booked), taken(property.booked), outside)!);
}
