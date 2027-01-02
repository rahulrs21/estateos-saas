"use client";

import Link from "next/link";
import { CalendarCheck2, CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";
import { dayKey, dayName, dayNumber, longDay, onDay, viewDays, type CalendarEntry } from "../model";
import type { CalendarData } from "../types";
import { at, between, describe, KIND_CLASSES } from "./calendar-ui";

/** The phone's calendar: the week's days to choose from, and the chosen day as a list. */
export function DayList({ data, hrefFor, onOpen }: { data: CalendarData; hrefFor: (day: string) => string; onOpen: (entry: CalendarEntry) => void }) {
  const entries = data.entries.filter(entry => onDay(entry, data.date)), tasks = data.tasks.filter(task => dayKey(Date.parse(task.due)) === data.date);
  // The day view holds one day only, so the others get no dot there.
  const has = (day: string) => data.entries.some(entry => onDay(entry, day));
  return <div data-testid="calendar-list">
    <nav aria-label="Days" className="grid grid-cols-7 border-b p-1.5">{viewDays("week", data.date).map(day => <Link key={day} href={hrefFor(day)} aria-label={longDay(day)} aria-current={day === data.date ? "date" : undefined} className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", day === data.date && "bg-primary text-primary-foreground")}>
      {dayName(day)}<span className={cn("text-base leading-5 font-semibold text-foreground", day === data.today && "text-primary", day === data.date && "text-primary-foreground")}>{dayNumber(day)}</span><span className={cn("size-1 rounded-full", has(day) ? day === data.date ? "bg-primary-foreground" : "bg-primary" : "bg-transparent")} aria-hidden="true" /></Link>)}</nav>
    <h2 className="px-4 pt-4 text-sm font-semibold">{longDay(data.date)}</h2>
    {entries.length || tasks.length ? <ul className="space-y-2 p-3">
      {tasks.map(task => <li key={task.id}><Link href={task.href} className="flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"><CalendarCheck2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{task.title}</span><span className="block truncate text-xs text-muted-foreground">{["Task", at(Date.parse(task.due)), task.detail].filter(Boolean).join(" · ")}</span></span></Link></li>)}
      {entries.map(entry => { const person = data.people.length > 1 ? data.people.find(row => row.id === entry.memberId) : undefined;
        return <li key={entry.id}><button type="button" onClick={() => onOpen(entry)} aria-label={describe(entry, data.people)} className={cn("block min-h-14 w-full rounded-lg border-l-4 px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", KIND_CLASSES[entry.kind], entry.done && "opacity-70")}>
          <span className="block text-xs opacity-80">{between(entry)}{person && ` · ${person.you ? "You" : person.name}`}</span><span className="block truncate text-sm font-semibold">{entry.title}</span>{entry.detail && <span className="block truncate text-xs opacity-80">{entry.detail}</span>}</button></li>; })}
    </ul> : <EmptyState icon={CalendarDays} title="Nothing planned" description="No appointments or tasks on this day." className="py-12" />}
  </div>;
}
