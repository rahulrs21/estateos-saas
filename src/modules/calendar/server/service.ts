import "server-only";

import { enforceRateLimit } from "@/lib/rate-limit/server";
import { idSchema, parseInput } from "@/modules/communications/server/validation";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { busyBlockSchema, moveViewingSchema, workingHoursSchema } from "../model";
import { asServer, sdk, type Context } from "./data";
import { warnOutsideHours } from "./time-check";

const iso = (value: string) => new Date(value).toISOString();

/** A viewing's new time or length. The database checks who may, and refuses a clash once unless it was accepted; working hours are checked first. */
export async function moveViewing(context: Context, leadId: string, viewingId: string, body: unknown) {
  if (context.membership.role === "MANAGER") throw new WorkspaceError("PERMISSION_DENIED", 403, "Managers can't book or move viewings. Ask the agent, an owner or an administrator.");
  const input = parseInput(moveViewingSchema, body), ids = { leadId: parseInput(idSchema, leadId), viewingId: parseInput(idSchema, viewingId) };
  if (!input.acceptClash) await warnOutsideHours(context, { ...ids, startsAt: input.scheduledAt, minutes: input.durationMinutes });
  await asServer("MoveLeadPropertyViewing", dc => sdk.moveLeadPropertyViewing(dc, {
    organizationId: context.organizationId, actorUid: context.request.user.uid, ...ids, expectedUpdatedAt: input.expectedUpdatedAt,
    scheduledAt: iso(input.scheduledAt), durationMinutes: input.durationMinutes, refuseClash: !input.acceptClash,
  }));
  return { moved: true };
}

export async function addBusyBlock(context: Context, body: unknown) {
  const input = parseInput(busyBlockSchema, body);
  await enforceRateLimit([{ rule: { scope: "calendar.block.member", limit: 60, windowSeconds: 3600 }, subject: context.membership.id }], "Too many changes. Wait a while and try again.");
  await asServer("AddCalendarBlock", dc => sdk.addCalendarBlock(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, title: input.title, startsAt: iso(input.startsAt), endsAt: iso(input.endsAt) }));
  return { added: true };
}

export async function removeBusyBlock(context: Context, id: string) {
  const blockId = parseInput(idSchema, id);
  await asServer("RemoveCalendarBlock", dc => sdk.removeCalendarBlock(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, id: blockId }));
  return { removed: true };
}

export async function saveWorkingHours(context: Context, body: unknown) {
  const { week } = parseInput(workingHoursSchema, body);
  await asServer("SaveWorkingHours", dc => sdk.saveWorkingHours(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, week }));
  return { saved: true };
}
