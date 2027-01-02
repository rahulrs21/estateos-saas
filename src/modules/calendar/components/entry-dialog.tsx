"use client";

import Link from "next/link";
import { Clock, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LeadFormMessage } from "@/modules/leads/components/lead-ui";
import { dayKey, ENTRY_LABELS, lengthLabel, longDay, MINUTE, type CalendarEntry } from "../model";
import type { CalendarPerson } from "../types";
import { at, between } from "./calendar-ui";
import { useCalendarAction } from "./use-calendar-action";

const CONFIRMATION = { PENDING: "Awaiting confirmation", CONFIRMED: "Confirmed by customer", DECLINED: "Declined by customer" };
const OPEN: Partial<Record<CalendarEntry["kind"], string>> = { VIEWING: "Open lead", MEETING: "Open meeting", VIDEO_CALL: "Open call" };

/** One appointment, with what the person may do about it. */
export function EntryDialog({ entry, person, organizationId, onMove, onClose }: { entry: CalendarEntry; person?: CalendarPerson; organizationId: string; onMove: () => void; onClose: () => void }) {
  const { run, pending, error } = useCalendarAction(organizationId);
  const sameDay = dayKey(entry.start) === dayKey(entry.end - 1);
  const rows: Array<[string, string]> = [
    ["When", sameDay ? `${longDay(dayKey(entry.start))}, ${between(entry)}` : `${longDay(dayKey(entry.start))}, ${at(entry.start)} to ${longDay(dayKey(entry.end))}, ${at(entry.end)}`],
    ...(entry.viewing ? [["Length", lengthLabel((entry.end - entry.start) / MINUTE)]] as Array<[string, string]> : []),
    ...(entry.detail ? [[entry.viewing ? "Property" : "Details", entry.detail]] as Array<[string, string]> : []),
    ...(person ? [["Whose", person.you ? "Yours" : person.name]] as Array<[string, string]> : []),
    ...(entry.viewing ? [["Client", CONFIRMATION[entry.viewing.confirmation]]] as Array<[string, string]> : []),
    ...(entry.viewing?.notes ? [["Notes", entry.viewing.notes]] as Array<[string, string]> : []),
  ];
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent className="max-h-[90dvh] max-w-[calc(100%-1rem)] gap-4 overflow-y-auto p-5 sm:max-w-md sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">{entry.title}</DialogTitle><DialogDescription>{entry.kind === "BUSY" ? "Something is booked then. Its details are private." : `${ENTRY_LABELS[entry.kind]}${entry.done ? ", done" : ""}`}</DialogDescription></DialogHeader>
      <dl className="space-y-2 text-sm">{rows.map(([name, value]) => <div key={name} className="grid grid-cols-[5rem_1fr] gap-3"><dt className="text-muted-foreground">{name}</dt><dd className="min-w-0 whitespace-pre-wrap break-words">{value}</dd></div>)}</dl>
      <LeadFormMessage message={error} />
      {(entry.href || entry.viewing?.movable || entry.blockId) && <div className="flex flex-wrap justify-end gap-2">
        {entry.blockId && <Button variant="outline" disabled={pending} onClick={async () => { if (await run(`/api/calendar/blocks/${entry.blockId}/remove`, {}, "Busy time removed.")) onClose(); }}><Trash2 aria-hidden="true" />Remove</Button>}
        {entry.viewing?.movable && <Button variant="outline" onClick={onMove}><Clock aria-hidden="true" />Change time</Button>}
        {entry.href && <Link href={entry.href} className={buttonVariants()}>{OPEN[entry.kind]}</Link>}
      </div>}
    </DialogContent>
  </Dialog>;
}
