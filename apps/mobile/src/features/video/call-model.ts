import type { MobileVideoCall, MobileVideoCallDetail } from "@estateos/shared/mobile";

import { meetingTime } from "@/features/meetings/meeting-model";

/** The host, then who was invited, then guests: the first three by name. */
export function peopleLine(call: Pick<MobileVideoCall, "host" | "people" | "guests">): string {
  const names = [call.host, ...call.people.map(person => person.name), ...call.guests];
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");
}

export const callEnd = (call: Pick<MobileVideoCall, "startsAt" | "durationMinutes">) => new Date(Date.parse(call.startsAt) + call.durationMinutes * 60_000).toISOString();

/** When it is planned, or when it was and how long it lasted. */
export function callWhen(call: Pick<MobileVideoCall, "status" | "startsAt" | "durationMinutes" | "minutes">, now: Date): string {
  if (call.status === "LIVE") return "Live now";
  if (call.status === "SCHEDULED" || call.status === "CANCELLED") return meetingTime(call.startsAt, callEnd(call), now);
  return `${meetingTime(call.startsAt, call.startsAt, now).split(" – ")[0]} · ${call.minutes < 1 ? "under a minute" : `${call.minutes} min`}`;
}

/** What an invited colleague did, for the list of people. */
export function inviteeState(row: MobileVideoCallDetail["invitees"][number], open: boolean): string {
  if (row.joinedAt) return "Joined";
  if (row.ringing) return "Ringing";
  if (row.status === "DECLINED") return "Declined";
  return open ? "Invited" : "Did not join";
}
