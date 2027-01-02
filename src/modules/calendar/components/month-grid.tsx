"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { dayKey, dayName, dayNumber, longDay, onDay, viewDays, type CalendarEntry } from "../model";
import type { CalendarData } from "../types";
import { at, describe, initials, KIND_DOTS } from "./calendar-ui";

const SHOWN = 3;

/** A month of whole weeks. A day lists its first appointments and links to the rest. */
export function MonthGrid({ data, dayHref, onOpen }: { data: CalendarData; dayHref: (day: string) => string; onOpen: (entry: CalendarEntry) => void }) {
  const days = viewDays("month", data.date), month = data.date.slice(0, 7), several = data.people.length > 1;
  return <div className="overflow-x-auto"><div className="min-w-[760px]" data-testid="calendar-month">
    <div className="grid grid-cols-7 border-b">{days.slice(0, 7).map(day => <span key={day} className="border-l px-2 py-2 text-xs font-medium text-muted-foreground first:border-l-0">{dayName(day)}</span>)}</div>
    <div className="grid grid-cols-7">{days.map((day, index) => {
      const entries = data.entries.filter(entry => onDay(entry, day)), tasks = data.tasks.filter(task => dayKey(Date.parse(task.due)) === day).length, more = entries.length - SHOWN;
      return <div key={day} className={cn("min-h-28 min-w-0 space-y-1 border-l p-1.5", index % 7 === 0 && "border-l-0", index >= 7 && "border-t", day.slice(0, 7) !== month && "bg-muted/40")}>
        <Link href={dayHref(day)} aria-label={longDay(day)} aria-current={day === data.today ? "date" : undefined} className={cn("inline-flex size-6 items-center justify-center rounded-full text-xs font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", day.slice(0, 7) !== month && "text-muted-foreground", day === data.today && "bg-primary text-primary-foreground hover:bg-primary/90")}>{dayNumber(day)}</Link>
        <ul className="space-y-0.5">{entries.slice(0, SHOWN).map(entry => <li key={entry.id}><button type="button" onClick={() => onOpen(entry)} aria-label={describe(entry, data.people)} title={describe(entry, data.people)} className={cn("flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left text-[11px] leading-4 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", entry.done && "opacity-70")}>
          <span className={cn("size-1.5 shrink-0 rounded-full", KIND_DOTS[entry.kind])} aria-hidden="true" /><span className="shrink-0 text-muted-foreground tabular-nums">{at(entry.start)}</span><span className="truncate font-medium">{several && `${initials(data.people.find(person => person.id === entry.memberId)?.name ?? "")} · `}{entry.title}</span></button></li>)}</ul>
        {more > 0 && <Link href={dayHref(day)} className="block px-1 text-[11px] text-muted-foreground underline-offset-2 hover:underline">{more} more</Link>}
        {tasks > 0 && <Link href={dayHref(day)} className="block px-1 text-[11px] text-muted-foreground underline-offset-2 hover:underline">{tasks} {tasks === 1 ? "task" : "tasks"}</Link>}
      </div>;
    })}</div>
  </div></div>;
}
