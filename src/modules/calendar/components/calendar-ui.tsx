import { cn } from "@/lib/utils";
import { formatDubaiTime } from "@/modules/leads/format-date";
import { ENTRY_LABELS, type CalendarEntry, type EntryKind } from "../model";
import type { CalendarPerson } from "../types";

/** One colour for each kind, with a solid edge, so it also reads without the colour next to its label. */
export const KIND_CLASSES: Record<EntryKind, string> = {
  VIEWING: "border-l-teal-600 bg-teal-50 text-teal-950 dark:border-l-teal-400 dark:bg-teal-950 dark:text-teal-50",
  MEETING: "border-l-blue-600 bg-blue-50 text-blue-950 dark:border-l-blue-400 dark:bg-blue-950 dark:text-blue-50",
  VIDEO_CALL: "border-l-violet-600 bg-violet-50 text-violet-950 dark:border-l-violet-400 dark:bg-violet-950 dark:text-violet-50",
  BLOCK: "border-l-amber-600 bg-amber-50 text-amber-950 dark:border-l-amber-400 dark:bg-[#33301f] dark:text-amber-50",
  BUSY: "border-l-zinc-400 bg-zinc-100 text-zinc-700 dark:border-l-zinc-500 dark:bg-zinc-800 dark:text-zinc-200",
};
export const KIND_DOTS: Record<EntryKind, string> = { VIEWING: "bg-teal-600 dark:bg-teal-400", MEETING: "bg-blue-600 dark:bg-blue-400", VIDEO_CALL: "bg-violet-600 dark:bg-violet-400", BLOCK: "bg-amber-600 dark:bg-amber-400", BUSY: "bg-zinc-400 dark:bg-zinc-500" };

export const at = (time: number) => formatDubaiTime(new Date(time).toISOString());
export const between = (entry: { start: number; end: number }) => `${at(entry.start)} to ${at(entry.end)}`;
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase() || "?";
/** Everything a card shows, in words, for screen readers and as its tooltip. */
export function describe(entry: CalendarEntry, people: CalendarPerson[]) {
  const person = people.length > 1 ? people.find(row => row.id === entry.memberId) : undefined;
  return [entry.kind === "BUSY" || entry.title === ENTRY_LABELS[entry.kind] ? ENTRY_LABELS[entry.kind] : `${ENTRY_LABELS[entry.kind]}: ${entry.title}`, between(entry), entry.detail, person && (person.you ? "You" : person.name), entry.done && "Done"].filter(Boolean).join(", ");
}

export function Legend() {
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Colours">{(Object.keys(ENTRY_LABELS) as EntryKind[]).map(kind => <li key={kind} className="inline-flex items-center gap-1.5"><span className={cn("size-2.5 rounded-sm", KIND_DOTS[kind])} aria-hidden="true" />{kind === "BLOCK" ? "Your busy time" : kind === "BUSY" ? "Busy" : `${ENTRY_LABELS[kind]}s`}</li>)}</ul>;
}
