"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { ArrowRight, CalendarClock, Clock3, Eye, MessagesSquare, PhoneCall, PhoneMissed, PhoneOutgoing, RefreshCw, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DashboardCard, RankedList, SectionEmpty } from "@/modules/dashboard/components/dashboard-card";
import { RatioBar } from "@/modules/dashboard/components/kpi-card";
import { DashboardMotion, Reveal } from "@/modules/dashboard/components/motion";
import { communicationsGet, errorMessage, formatDuration } from "../client";
import { CALL_OUTCOME_LABELS } from "../model";
import type { CommunicationDashboardView } from "../server/hub";
import { AgentName, CallActivityChart, HubCallRow, HubStat, Segmented } from "./hub-ui";
import { twelveHour } from "@/modules/leads/format-date";

type ListKey = "recent" | "missed" | "leadCalls" | "needsFollowUp";
const LISTS: Record<ListKey, {label: string; empty: string}> = {
  recent: {label: "Recent", empty: "No calls yet."},
  missed: {label: "Missed calls", empty: "No missed calls. Incoming calls nobody answered appear here."},
  leadCalls: {label: "On leads", empty: "No calls on leads yet."},
  needsFollowUp: {label: "Follow-up needed", empty: "Nothing waiting. Calls marked as needing a follow-up that has not been scheduled appear here."},
};

const agendaDay = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", day: "numeric"});
const agendaMonth = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", month: "short"});
const agendaTime = twelveHour({timeZone: "Asia/Dubai", weekday: "short", minute: "2-digit"});

/** A date block, the item and its time; overdue follow-ups are marked in text as well as colour. */
function AgendaItem({at, href, title, meta, icon: Icon, overdue}: {at: string; href: string; title: string; meta: ReactNode; icon: typeof Eye; overdue: boolean}) {
  const date = new Date(at);
  return <li>
    <Link href={href} className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
      <span className={cn("flex w-11 shrink-0 flex-col items-center rounded-lg border py-1 leading-none", overdue ? "border-destructive/30 bg-destructive/5 text-destructive" : "bg-card")}>
        <span className="text-[10px] font-medium uppercase">{agendaMonth.format(date)}</span>
        <span className="mt-0.5 text-base font-semibold tabular-nums">{agendaDay.format(date)}</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium group-hover:underline"><Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="truncate">{title}</span></p>
        <p className="truncate text-xs text-muted-foreground">{meta}</p>
      </div>
      <span className={cn("shrink-0 text-[11px] tabular-nums", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>{overdue ? "Overdue" : agendaTime.format(date)}</span>
    </Link>
  </li>;
}

/** Real counts from stored calls only; attempts, answered calls, conversations and outcomes are shown apart. */
export function CommunicationsDashboard() {
  const panelId = useId();
  const [view, setView] = useState<CommunicationDashboardView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState<ListKey>("recent");
  /** When the data was loaded: overdue follow-ups are judged against it (never the clock during render). */
  const [loadedAt, setLoadedAt] = useState(0);
  /** Developer tools only: simulated calls are never counted unless asked for. */
  const [withSimulated, setWithSimulated] = useState(false);
  const load = useCallback(() => communicationsGet<CommunicationDashboardView>(`/api/communications/dashboard${withSimulated ? "?includeSimulated=1" : ""}`, "Communications could not be loaded.")
    .then(result => { setView(result); setLoadedAt(Date.now()); setError(null); }, problem => setError(errorMessage(problem, "Communications could not be loaded."))), [withSimulated]);
  useEffect(() => { void load(); }, [load]);

  if (error) return <div role="alert" className="space-y-3 rounded-xl border bg-card p-6"><p className="text-sm text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div>;
  if (!view) return <div role="status" aria-label="Loading communications" className="space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{Array.from({length: 5}, (_, index) => <div key={index} className={cn("h-28 animate-pulse rounded-xl border bg-card", index === 4 && "col-span-2 lg:col-span-1")} />)}</div>
    <div className="grid gap-4 xl:grid-cols-3"><div className="h-80 animate-pulse rounded-xl border bg-card xl:col-span-2" /><div className="h-80 animate-pulse rounded-xl border bg-card" /></div>
  </div>;

  const {totals} = view;
  const recorded = totals.attempts + totals.incoming + totals.inProgress;
  const answerRate = totals.attempts ? Math.round(totals.answered / totals.attempts * 100) : null;
  const outcomes = view.outcomes.filter(item => item.count > 0).sort((a, b) => b.count - a.count);
  const outcomeTotal = outcomes.reduce((sum, item) => sum + item.count, 0);
  const agenda = [
    ...view.followUps.map(item => ({key: `f${item.id}`, at: item.dueAt, href: `/leads/${item.leadId}#follow-up-history`, title: item.title, icon: CalendarClock,
      meta: `Follow-up · ${item.lead.fullName} · ${item.assignedUser.userProfile?.displayName || item.assignedUser.email}`, overdue: Date.parse(item.dueAt) < loadedAt})),
    ...view.viewings.map(item => ({key: `v${item.id}`, at: item.scheduledAt, href: `/leads/${item.leadId}#lead-viewings`, title: `Viewing with ${item.lead.fullName}`, icon: Eye, meta: "Property viewing", overdue: false})),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const rows = view[list];

  return <DashboardMotion><div className="space-y-4">
    {view.simulated.available && <label className="flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground" data-testid="include-simulated">
      <input type="checkbox" className="size-4 accent-primary" checked={withSimulated} onChange={event => setWithSimulated(event.target.checked)} />
      Include simulated records (developer tools; {view.simulated.count} in this period). They are labelled SIMULATED and never count otherwise.</label>}

    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 font-medium text-foreground"><Clock3 className="size-3.5 text-muted-foreground" aria-hidden="true" />Last {view.periodDays} days</span>
      <span>{view.companyWide ? "All company calls" : "Calls you handled and calls on your leads"}{view.truncated ? ", based on the most recent 1,000 calls" : ""}. A dial attempt is not a conversation.</span>
    </p>

    {recorded === 0 ? <Reveal><div className="rounded-xl border border-dashed bg-card p-8 text-center"><p className="text-sm font-medium">No calls recorded in the last {view.periodDays} days</p><p className="mt-1 text-sm text-muted-foreground">Calls appear here when agents log them from a lead or contact, or when a verified provider reports them.</p><Link href="/leads" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Open leads<ArrowRight className="size-3.5" aria-hidden="true" /></Link></div></Reveal>
      : <Reveal><section aria-label="Call totals" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <HubStat label="Outgoing attempts" value={totals.attempts} icon={PhoneOutgoing} tone="teal" detail="Finished outgoing calls, answered or not" />
        <HubStat label="Answered" value={totals.answered} icon={PhoneCall} tone="green" detail={answerRate === null ? "No attempts yet" : "Of outgoing attempts"}
          meter={answerRate !== null && <RatioBar percent={answerRate} label={`${answerRate}% answer rate`} />} />
        <HubStat label="Missed incoming" value={totals.missed} icon={PhoneMissed} tone="rose" detail={`${totals.incoming} incoming in total`}
          meter={totals.incoming > 0 && <RatioBar percent={totals.missed / totals.incoming * 100} label={`${Math.round(totals.missed / totals.incoming * 100)}% missed`} tone="rose" />} />
        <HubStat label="Conversations" value={totals.conversations} icon={MessagesSquare} tone="violet" detail="Answered calls with an outcome recorded" />
        <div className="col-span-2 lg:col-span-1"><HubStat label="Average answered call" value={totals.averageAnsweredSeconds === null ? "—" : formatDuration(totals.averageAnsweredSeconds)} icon={Clock3} tone="blue" detail="Length only; not a quality measure" /></div>
      </section></Reveal>}

    {recorded > 0 && <div className="grid items-stretch gap-4 xl:grid-cols-3">
      <Reveal index={1} className="xl:col-span-2"><DashboardCard title="Call activity" description={`Finished calls per day, last ${view.periodDays} days (Dubai time).`}>
        <CallActivityChart daily={view.daily} />
      </DashboardCard></Reveal>
      <Reveal index={2}><DashboardCard title="Call outcomes" description="What agents recorded on answered calls. An outcome is not a sale.">
        {outcomes.length ? <RankedList rows={outcomes.map(item => ({label: CALL_OUTCOME_LABELS[item.outcome], count: item.count}))} total={outcomeTotal} unit="calls" />
          : <SectionEmpty>No outcomes recorded yet.</SectionEmpty>}
      </DashboardCard></Reveal>
    </div>}

    <div className="grid items-stretch gap-4 xl:grid-cols-3">
      <Reveal index={3} className="xl:col-span-2"><DashboardCard title="Calls" stackActionOnMobile
        action={<Link href="/communications/calls" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">All calls<ArrowRight className="size-3.5" aria-hidden="true" /></Link>}
        description="Newest first. Open a call for its notes, recording and summary.">
        <Segmented label="Which calls" value={list} onChange={setList} className="mb-3"
          options={(Object.keys(LISTS) as ListKey[]).map(key => ({value: key, label: <>{LISTS[key].label}{key === "missed" && totals.missed > 0 && <span className="rounded-full bg-(--tile-rose) px-1.5 text-[10px] text-(--tile-rose-fg) tabular-nums">{totals.missed}</span>}</>}))} />
        <div id={panelId} aria-live="polite">
          {rows.length ? <ul className="-mx-2 divide-y divide-border/60" aria-label={LISTS[list].label}>{rows.map(call => <HubCallRow key={call.id} call={call} now={loadedAt} />)}</ul>
            : <SectionEmpty>{LISTS[list].empty}</SectionEmpty>}
        </div>
      </DashboardCard></Reveal>
      <Reveal index={4}><DashboardCard title="Coming up" description="Pending follow-ups and viewings in the next 7 days.">
        {agenda.length ? <ul className="-mx-2 space-y-0.5">{agenda.map(({key, ...item}) => <AgendaItem key={key} {...item} />)}</ul> : <SectionEmpty>Nothing scheduled.</SectionEmpty>}
      </DashboardCard></Reveal>
    </div>

    {view.companyWide && view.byAgent.length > 0 && <Reveal index={5}><DashboardCard title="Calls by agent" icon={UsersRound} description="Duration and volume alone do not measure the quality of an agent's work." contentClassName="px-0">
      <div className="overflow-x-auto"><Table aria-label="Calls by agent">
        <TableHeader><TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Agent</TableHead><TableHead className="text-right">Attempts</TableHead><TableHead className="min-w-40">Answered</TableHead>
          <TableHead className="text-right">Incoming</TableHead><TableHead className="text-right">Missed</TableHead><TableHead className="pr-5 text-right">Conversations</TableHead>
        </TableRow></TableHeader>
        <TableBody>{view.byAgent.map(row => <TableRow key={row.agentId}>
          <TableCell className="max-w-56 pl-5"><AgentName name={row.agentName} /></TableCell>
          <TableCell className="text-right tabular-nums">{row.attempts}</TableCell>
          <TableCell>{row.attempts ? <RatioBar percent={row.answered / row.attempts * 100} label={`${row.answered} · ${Math.round(row.answered / row.attempts * 100)}%`} /> : <span className="text-muted-foreground tabular-nums">{row.answered}</span>}</TableCell>
          <TableCell className="text-right tabular-nums">{row.incoming}</TableCell>
          <TableCell className={cn("text-right tabular-nums", row.missed > 0 && "font-medium text-(--tile-rose-fg)")}>{row.missed}</TableCell>
          <TableCell className="pr-5 text-right tabular-nums">{row.conversations}</TableCell>
        </TableRow>)}</TableBody>
      </Table></div>
    </DashboardCard></Reveal>}
  </div></DashboardMotion>;
}
