"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Clock, Coffee, UsersRound } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { CALENDAR_VIEWS, MAX_PEOPLE, periodLabel, step, type CalendarEntry, type CalendarView } from "../model";
import type { CalendarData } from "../types";
import { BookingRequests } from "./booking-links";
import { BookViewingDialog } from "./book-viewing-dialog";
import { Legend } from "./calendar-ui";
import { DayList } from "./day-list";
import { EntryDialog } from "./entry-dialog";
import { MonthGrid } from "./month-grid";
import { MoveViewingDialog } from "./move-viewing-dialog";
import { BusyTimeDialog, WorkingHoursDialog } from "./own-time-dialogs";
import { TimeGrid } from "./time-grid";

type Open = { kind: "entry"; entry: CalendarEntry } | { kind: "move"; entry: CalendarEntry; to?: number } | { kind: "book"; start?: number; assignee?: string } | { kind: "block" } | { kind: "hours" } | null;

export function CalendarPage({ data }: { data: CalendarData }) {
  const router = useRouter(), [open, setOpen] = useState<Open>(null), close = () => setOpen(null);
  const ids = data.people.map(person => person.id), onlyMe = ids.length === 1 && ids[0] === data.me;
  const href = (changes: { view?: CalendarView; date?: string; people?: string[] }) => {
    const people = changes.people ?? (onlyMe ? [] : ids), date = changes.date ?? data.date, query = new URLSearchParams({ view: changes.view ?? data.view });
    if (date !== data.today) query.set("date", date);
    if (people.length && !(people.length === 1 && people[0] === data.me)) query.set("people", people.join(","));
    return `/calendar?${query}`;
  };
  function toggle(id: string, shown: boolean) {
    const next = shown ? [...ids, id] : ids.filter(value => value !== id);
    router.push(href({ people: next.length ? next : [data.me] }), { scroll: false });
  }
  const openEntry = (entry: CalendarEntry) => setOpen({ kind: "entry", entry });
  const arrow = cn(buttonVariants({ variant: "outline", size: "icon" }), "size-9");
  return <div className="space-y-5">
    <PageHeader title="Calendar" description="Viewings, meetings and video calls. All times are in Dubai.">
      <Button variant="outline" onClick={() => setOpen({ kind: "hours" })}><Clock aria-hidden="true" />Working hours</Button>
      <Button variant="outline" onClick={() => setOpen({ kind: "block" })}><Coffee aria-hidden="true" />Block time</Button>
      {data.canBook && <Button onClick={() => setOpen({ kind: "book" })}><CalendarPlus aria-hidden="true" />Book viewing</Button>}
    </PageHeader>
    {data.canBook && <section aria-label="Booking requests" className={data.requests.length ? "space-y-3" : "contents"}>{data.requests.length > 0 && <h2 className="text-sm font-semibold">Clients waiting for your answer</h2>}<BookingRequests bookings={data.requests} organizationId={data.organizationId} withClient /></section>}
    <Card className="gap-0 overflow-hidden py-0 shadow-xs ring-border">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Link href={href({ date: data.today })} className={cn(buttonVariants({ variant: "outline" }), "h-9")}>Today</Link>
        <Link href={href({ date: step(data.view, data.date, -1) })} aria-label={`Previous ${data.view}`} className={arrow}><ChevronLeft aria-hidden="true" /></Link>
        <Link href={href({ date: step(data.view, data.date, 1) })} aria-label={`Next ${data.view}`} className={arrow}><ChevronRight aria-hidden="true" /></Link>
        <h2 className="ml-1 text-base font-semibold" aria-live="polite">{periodLabel(data.view, data.date)}</h2>
        <div className="flex items-center gap-2 max-md:w-full md:ml-auto">
          {data.members.length > 1 && <DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" className="h-9 md:max-w-60 max-md:flex-1" />}><UsersRound aria-hidden="true" /><span className="truncate">{onlyMe ? "My calendar" : ids.length === 1 ? data.people[0]!.name : `${ids.length} people`}</span><ChevronDown aria-hidden="true" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64"><DropdownMenuGroup><DropdownMenuLabel>{data.administers ? `Show up to ${MAX_PEOPLE} people` : "Colleagues show as busy only"}</DropdownMenuLabel>
              {data.members.map(member => { const shown = ids.includes(member.id); return <DropdownMenuCheckboxItem key={member.id} checked={shown} disabled={!shown && ids.length >= MAX_PEOPLE} onCheckedChange={checked => toggle(member.id, checked)} className="min-h-9"><span className="truncate">{member.you ? `${member.name} (you)` : member.name}</span></DropdownMenuCheckboxItem>; })}
            </DropdownMenuGroup></DropdownMenuContent></DropdownMenu>}
          <nav aria-label="View" className="hidden rounded-lg border bg-muted/50 p-0.5 md:flex">{CALENDAR_VIEWS.map(view => <Link key={view} href={href({ view })} aria-current={data.view === view ? "page" : undefined} className={cn("rounded-md px-3 py-1.5 text-sm capitalize transition-colors", data.view === view ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}>{view}</Link>)}</nav>
        </div>
      </div>
      {data.full && <p role="status" className="border-b bg-amber-500/10 px-4 py-2.5 text-sm">There is more here than one page can show. Choose fewer people or a shorter period.</p>}
      <div className="md:hidden"><DayList data={data} hrefFor={date => href({ date })} onOpen={openEntry} /></div>
      <div className="hidden md:block">{data.view === "month" ? <MonthGrid data={data} dayHref={date => href({ view: "day", date })} onOpen={openEntry} />
        : <TimeGrid data={data} dayHref={date => href({ view: "day", date })} onOpen={openEntry} onSlot={(start, assignee) => setOpen({ kind: "book", start, assignee })} onDrop={(entry, to) => setOpen({ kind: "move", entry, to })} />}</div>
      <div className="hidden border-t px-4 py-2.5 md:block"><Legend /></div>
    </Card>
    {open?.kind === "entry" && <EntryDialog entry={open.entry} person={data.people.length > 1 || !onlyMe ? data.people.find(person => person.id === open.entry.memberId) : undefined} organizationId={data.organizationId} onMove={() => setOpen({ kind: "move", entry: open.entry })} onClose={close} />}
    {open?.kind === "move" && open.entry.viewing?.leadId && <MoveViewingDialog organizationId={data.organizationId} onClose={close} to={open.to ? new Date(open.to).toISOString() : undefined}
      viewing={{ id: open.entry.viewing.id, leadId: open.entry.viewing.leadId, updatedAt: open.entry.viewing.updatedAt, start: new Date(open.entry.start).toISOString(), minutes: open.entry.viewing.minutes, about: [open.entry.title, open.entry.viewing.property].filter(Boolean).join(", ") }} />}
    {open?.kind === "book" && <BookViewingDialog start={open.start} assignee={open.assignee} onClose={close} />}
    {open?.kind === "block" && <BusyTimeDialog organizationId={data.organizationId} onClose={close} />}
    {open?.kind === "hours" && <WorkingHoursDialog week={data.myHours} organizationId={data.organizationId} onClose={close} />}
  </div>;
}
