import "server-only";

import type { Span } from "../booking";
import { HOUR, MINUTE, viewingMinutes, workingWeek } from "../model";
import { asServer, sdk } from "./data";

/** Stands for "no viewing", "no contact" and so on where an operation needs an ID; it matches nothing. */
export const NONE = "00000000-0000-4000-8000-000000000000";

const iso = (time: number) => new Date(time).toISOString();

/** When an agent or a property is taken, and the agent's week. `booked` is what is in the calendar; `busy` adds the times held for clients of booking links. */
export async function busyTimes(who: { organizationId: string; id: string; membershipId: string; propertyId: string; viewingId: string }, from: number, to: number) {
  const data = await asServer("BookingBusyTimes", dc => sdk.bookingBusyTimes(dc, { ...who, from: iso(from), to: iso(to), viewingsFrom: iso(from - 4 * HOUR), callsFrom: iso(from - 8 * HOUR) }));
  const lasting = (start: string, minutes: number): Span => ({ start: Date.parse(start), end: Date.parse(start) + minutes * MINUTE });
  const booked = [
    ...data.viewings.map(row => lasting(row.scheduledAt, viewingMinutes(row.durationMinutes))), ...data.videoCalls.map(row => lasting(row.startsAt, row.durationMinutes)),
    ...[...data.meetings, ...data.blocks].map(row => ({ start: Date.parse(row.startsAt), end: Date.parse(row.endsAt) })),
  ];
  return { booked, busy: [...booked, ...data.held.map(row => lasting(row.startsAt!, row.durationMinutes))], week: workingWeek(data.hours?.week) };
}
