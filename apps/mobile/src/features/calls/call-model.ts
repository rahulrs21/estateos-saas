import { CALL_DIRECTION_LABELS, CALL_OUTCOME_LABELS, CALL_STATUS_LABELS, type CallSource } from "@estateos/shared/calls";
import type { CallPeriod, MobileCall, MobileCallRow } from "@estateos/shared/mobile";

import { dayHeading } from "@/lib/dates";

/** "4 min"; nothing when no length was recorded. */
export function callLength(seconds: number): string | null {
  if (seconds <= 0) return null;
  return seconds < 60 ? "under a minute" : `${Math.round(seconds / 60)} min`;
}

export function callTitle(call: Pick<MobileCall, "outcome" | "callStatus">) {
  return call.outcome ? CALL_OUTCOME_LABELS[call.outcome] : CALL_STATUS_LABELS[call.callStatus];
}

export const callCustomer = (call: Pick<MobileCallRow, "lead" | "contact" | "number">) => call.lead?.fullName ?? call.contact?.fullName ?? call.number ?? "Unknown caller";

/** An incoming call that ended without anyone answering. */
export const missedCall = (call: Pick<MobileCall, "direction" | "callStatus" | "answered">) =>
  call.direction === "INBOUND" && !call.answered && call.callStatus !== "INITIATED" && call.callStatus !== "RINGING";

export const callDirection = (call: Pick<MobileCall, "direction" | "callStatus" | "answered">) => (missedCall(call) ? "Missed" : CALL_DIRECTION_LABELS[call.direction]);

export const SOURCE_LABELS: Record<CallSource, string> = { MANUAL: "Logged by hand", PROVIDER: "Calling provider", AI_AGENT: "AI assistant", SIMULATED: "Simulated" };
export const PERIOD_LABELS: Record<CallPeriod, string> = { TODAY: "Today", WEEK: "Last 7 days", MONTH: "Last 30 days" };

export type CallListItem = { type: "day"; key: string; label: string } | { type: "call"; key: string; call: MobileCallRow };

/** The calls under a heading for each Dubai day. A call that moved between two pages is listed once. */
export function callItems(calls: readonly MobileCallRow[], now: Date): CallListItem[] {
  const seen = new Set<string>();
  const items: CallListItem[] = [];
  let day = "";
  for (const call of calls) {
    if (seen.has(call.id)) continue;
    seen.add(call.id);
    const label = dayHeading(call.startedAt, now);
    if (label !== day) { items.push({ type: "day", key: `day:${label}`, label }); day = label; }
    items.push({ type: "call", key: call.id, call });
  }
  return items;
}
