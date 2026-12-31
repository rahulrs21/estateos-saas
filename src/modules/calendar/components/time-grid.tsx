"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent, type MouseEvent } from "react";
import { CalendarCheck2 } from "lucide-react";
import { useLiveClock } from "@/components/layout/use-live-clock";
import { cn } from "@/lib/utils";
import { clockMinutes, closedHours, dayKey, dayName, dayNumber, dayStart, lanes, minuteOfDay, MINUTE, onDay, snapToQuarter, viewDays, weekday, type CalendarEntry, type WorkingWeek } from "../model";
import type { CalendarData, CalendarPerson, CalendarTask } from "../types";
import { at, between, describe, initials, KIND_CLASSES } from "./calendar-ui";

const HOUR_PX = 48, FULL = 24 * 60, DRAG = "application/x-estateos-viewing";
const ahead = (time: number) => time > Date.now();
const px = (minutes: number) => minutes / 60 * HOUR_PX;

interface Column { key: string; day: string; people: CalendarPerson[]; head: "day" | "person" }

/** Outside the hours of everyone in the column. */
function shaded(people: CalendarPerson[], hours: CalendarData["hours"], day: string) {
  const working = people.flatMap(person => hours[person.id]?.[weekday(day)] ?? []);
  if (!working.length) return [{ from: 0, to: FULL }];
  const start = working.reduce((least, row) => clockMinutes(row.start) < clockMinutes(least) ? row.start : least, working[0]!.start), end = working.reduce((most, row) => clockMinutes(row.end) > clockMinutes(most) ? row.end : most, working[0]!.end);
  return closedHours(Array.from({ length: 7 }, () => ({ start, end })) as WorkingWeek, day);
}

/** Its own component, so the clock redraws one line and not the whole grid. */
function NowLine({ day }: { day: string }) {
  const now = useLiveClock()?.getTime();
  return now !== undefined && day === dayKey(now) ? <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-500" style={{ top: px(minuteOfDay(now)) }} /> : null;
}

function TaskList({ tasks, href }: { tasks: CalendarTask[]; href: string }) {
  return <ul className="space-y-1">{tasks.slice(0, 2).map(task => <li key={task.id}><Link href={task.href} title={[task.title, task.detail, at(Date.parse(task.due))].filter(Boolean).join(", ")} className="flex items-center gap-1 rounded border bg-background px-1.5 py-0.5 text-[11px] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"><CalendarCheck2 className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="truncate">{task.title}</span></Link></li>)}
    {tasks.length > 2 && <li><Link href={href} className="px-1.5 text-[11px] text-muted-foreground underline-offset-2 hover:underline">{tasks.length - 2} more</Link></li>}</ul>;
}

/** Day and week: hours down, and across the days of a week, or on one day a column for each person. */
export function TimeGrid({ data, dayHref, onOpen, onSlot, onDrop }: { data: CalendarData; dayHref: (day: string) => string; onOpen: (entry: CalendarEntry) => void; onSlot: (start: number, memberId?: string) => void; onDrop: (entry: CalendarEntry, start: number) => void }) {
  const scroller = useRef<HTMLDivElement>(null), dragged = useRef<{ entry: CalendarEntry; grabbed: number } | null>(null);
  const [target, setTarget] = useState<{ key: string; from: number } | null>(null);
  const several = data.people.length > 1;
  const columns: Column[] = data.view === "day" ? data.people.map(person => ({ key: person.id, day: data.date, people: [person], head: "person" })) : viewDays("week", data.date).map(day => ({ key: day, day, people: data.people, head: "day" }));
  const tasksOf = (column: Column) => column.people.some(person => person.you) ? data.tasks.filter(task => dayKey(Date.parse(task.due)) === column.day) : [];
  const anyTasks = columns.some(column => tasksOf(column).length > 0);
  const period = `${data.view}-${data.date}`;
  useEffect(() => { scroller.current?.scrollTo({ top: px(7 * 60) - 12 }); }, [period]);

  const minuteAt = (event: MouseEvent<HTMLElement> | DragEvent<HTMLElement>) => (event.clientY - event.currentTarget.getBoundingClientRect().top) / HOUR_PX * 60;
  function slot(event: MouseEvent<HTMLElement>, column: Column) {
    if (event.target !== event.currentTarget) return;
    const start = dayStart(column.day) + Math.floor(minuteAt(event) / 30) * 30 * MINUTE;
    if (ahead(start)) onSlot(start, column.people.length === 1 ? column.people[0]!.id : undefined);
  }
  /** A viewing keeps its person: in the day view it only moves within their column. */
  const accepts = (column: Column) => dragged.current && column.people.some(person => person.id === dragged.current!.entry.memberId);
  const dropAt = (event: DragEvent<HTMLElement>) => snapToQuarter(minuteAt(event) - dragged.current!.grabbed);

  const grid = { gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(${data.view === "day" ? "9rem" : "6.5rem"}, 1fr))` };
  return <div className="overflow-x-auto"><div className="min-w-fit">
    <div ref={scroller} data-testid="calendar-grid" className="relative max-h-[calc(100dvh-17rem)] min-h-96 overflow-y-auto overscroll-contain">
      <div className="sticky top-0 z-20 border-b bg-card">
        <div className="grid" style={grid}><span />{columns.map(column => <div key={column.key} className="border-l px-2 py-2 text-center">
          {column.head === "day" ? <Link href={dayHref(column.day)} className={cn("inline-flex items-baseline gap-1.5 rounded-md px-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", column.day === data.today && "font-semibold text-primary")}>{dayName(column.day)}<span className={cn("text-base font-semibold text-foreground", column.day === data.today && "text-primary")}>{dayNumber(column.day)}</span></Link>
            : <span className="block truncate text-sm font-medium">{column.people[0]!.you ? "You" : column.people[0]!.name}</span>}</div>)}</div>
        {anyTasks && <div className="grid border-t" style={grid}><span className="px-1.5 py-1.5 text-right text-[11px] text-muted-foreground">Tasks</span>{columns.map(column => <div key={column.key} className="min-w-0 border-l p-1"><TaskList tasks={tasksOf(column)} href="/workspace/tasks" /></div>)}</div>}
      </div>
      <div className="grid" style={{ ...grid, height: px(FULL) }}>
        <div className="relative" aria-hidden="true">{Array.from({ length: 23 }, (_, index) => index + 1).map(hour => <span key={hour} className="absolute right-1.5 -translate-y-1/2 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums" style={{ top: px(hour * 60) }}>{hour % 12 || 12} {hour < 12 ? "AM" : "PM"}</span>)}</div>
        {columns.map(column => {
          const placed = lanes(data.entries.filter(entry => column.people.some(person => person.id === entry.memberId)).flatMap(entry => {
            const part = onDay(entry, column.day);
            // A short appointment is drawn tall enough to read, and takes its place in the lanes at that height.
            return part ? [{ entry, ...part, to: Math.min(FULL, Math.max(part.to, part.from + 25)) }] : [];
          }));
          return <div key={column.key} data-day={column.day} data-member={column.people.length === 1 ? column.people[0]!.id : undefined} onClick={data.canBook ? event => slot(event, column) : undefined}
            onDragOver={event => { if (!accepts(column)) return; event.preventDefault(); const from = dropAt(event); setTarget(current => current?.key === column.key && current.from === from ? current : { key: column.key, from }); }}
            onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(null); }}
            onDrop={event => { if (!accepts(column)) return; event.preventDefault(); const { entry } = dragged.current!, start = dayStart(column.day) + dropAt(event) * MINUTE; setTarget(null); dragged.current = null; if (start !== entry.start) onDrop(entry, start); }}
            className={cn("relative border-l", data.canBook && "cursor-pointer")}>
            {shaded(column.people, data.hours, column.day).map(part => <span key={part.from} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bg-muted/60 dark:bg-black/25" style={{ top: px(part.from), height: px(part.to - part.from) }} />)}
            {Array.from({ length: 23 }, (_, index) => <span key={index} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t" style={{ top: px((index + 1) * 60) }} />)}
            {target?.key === column.key && <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 z-10 border-t-2 border-primary" style={{ top: px(target.from) }}><span className="absolute -top-2.5 left-0 rounded bg-primary px-1 text-[11px] font-medium text-primary-foreground">{at(dayStart(column.day) + target.from * MINUTE)}</span></span>}
            {placed.map(({ entry, from, to, lane, lanes: count }) => <button key={entry.id} type="button" aria-label={describe(entry, data.people)} title={describe(entry, data.people)} onClick={() => onOpen(entry)} draggable={entry.viewing?.movable ?? false}
              onDragStart={event => { event.dataTransfer.setData(DRAG, entry.viewing!.id); event.dataTransfer.effectAllowed = "move"; dragged.current = { entry, grabbed: (event.clientY - event.currentTarget.getBoundingClientRect().top) / HOUR_PX * 60 }; }}
              onDragEnd={() => { dragged.current = null; setTarget(null); }}
              className={cn("absolute z-[5] flex flex-col overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-xs leading-4 ring-1 ring-card outline-none hover:z-10 hover:brightness-95 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring dark:hover:brightness-110", KIND_CLASSES[entry.kind], entry.viewing?.movable && "cursor-grab active:cursor-grabbing", entry.done && "opacity-70")}
              style={{ top: px(from) + 1, height: px(to - from) - 2, left: `calc(${lane / count * 100}% + 2px)`, width: `calc(${100 / count}% - 4px)` }}>
              <span className="flex max-w-full items-center gap-1 font-medium">{several && data.view === "week" && <span className="shrink-0 rounded bg-foreground/10 px-1 text-[10px] leading-3.5 font-semibold">{initials(data.people.find(person => person.id === entry.memberId)?.name ?? "")}</span>}<span className="truncate">{entry.title}</span></span>
              {to - from >= 45 && <span className="truncate opacity-80">{between(entry)}</span>}
              {to - from >= 75 && entry.detail && <span className="truncate opacity-80">{entry.detail}</span>}
            </button>)}
            <NowLine day={column.day} />
          </div>;
        })}
      </div>
    </div>
  </div></div>;
}
