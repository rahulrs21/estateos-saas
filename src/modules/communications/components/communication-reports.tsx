"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarCheck, MessagesSquare, PhoneIncoming, PhoneOutgoing, RefreshCw, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DashboardCard, RankedList, SectionEmpty } from "@/modules/dashboard/components/dashboard-card";
import { RatioBar } from "@/modules/dashboard/components/kpi-card";
import { DashboardMotion, Reveal } from "@/modules/dashboard/components/motion";
import { selectClassName } from "@/modules/leads/components/lead-ui";
import { communicationsGet, errorMessage, formatDuration } from "../client";
import { CALL_OUTCOME_LABELS } from "../model";
import type { CommunicationReportView } from "../server/reports";
import { AgentName, HubStat } from "./hub-ui";

/** Calls and meetings over a period: attempts, answered calls, conversations and outcomes kept apart. */
export function CommunicationReports() {
  const [filters, setFilters] = useState<{from?: string; to?: string; agent?: string}>({});
  /** Developer tools only: simulated records are never counted unless asked for. */
  const [withSimulated, setWithSimulated] = useState(false);
  const [view, setView] = useState<CommunicationReportView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    const query = new URLSearchParams(Object.entries({...filters, includeSimulated: withSimulated ? "1" : undefined}).filter((entry): entry is [string, string] => Boolean(entry[1])));
    return communicationsGet<CommunicationReportView>(`/api/communications/reports?${query}`, "The report could not be loaded.")
      .then(result => { setView(result); setError(null); }, problem => setError(errorMessage(problem, "The report could not be loaded.")));
  }, [filters, withSimulated]);
  useEffect(() => { void load(); }, [load]);
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setFilters({from: String(form.get("from") ?? "") || undefined, to: String(form.get("to") ?? "") || undefined, agent: String(form.get("agent") ?? "") || undefined});
  }

  const outcomes = view ? view.outcomes.filter(item => item.count > 0).sort((a, b) => b.count - a.count) : [];
  const outcomeTotal = outcomes.reduce((sum, item) => sum + item.count, 0);
  const answerRate = view && view.totals.attempts ? Math.round(view.totals.answered / view.totals.attempts * 100) : null;
  const meetingsTotal = view ? view.meetings.held + view.meetings.scheduled + view.meetings.noShow + view.meetings.cancelled : 0;
  return <DashboardMotion><div className="space-y-4">
    {view && <form onSubmit={apply} className="flex flex-wrap items-end gap-2 rounded-lg border bg-card px-3 py-2.5" aria-label="Report filters">
      <div className="space-y-1"><label htmlFor="report-from" className="text-[11px] font-medium text-muted-foreground">From (Dubai)</label><Input id="report-from" name="from" type="date" className="h-8 text-xs" defaultValue={view.from} key={`f${view.from}`} /></div>
      <div className="space-y-1"><label htmlFor="report-to" className="text-[11px] font-medium text-muted-foreground">To</label><Input id="report-to" name="to" type="date" className="h-8 text-xs" defaultValue={view.to} key={`t${view.to}`} /></div>
      {view.companyWide && <div className="space-y-1"><label htmlFor="report-agent" className="text-[11px] font-medium text-muted-foreground">Agent</label>
        <select id="report-agent" name="agent" className={cn(selectClassName, "h-8 text-xs")} defaultValue={view.agent ?? ""}><option value="">Everyone</option>{view.agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></div>}
      <Button type="submit" size="sm" className="h-8">Show report</Button>
      <p className="ml-auto self-center text-xs text-muted-foreground">{view.companyWide ? "Company-wide." : "Your own calls and meetings."} Up to 92 days.</p>
    </form>}
    {error ? <div className="space-y-2 rounded-lg border bg-card p-6"><p role="alert" className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw aria-hidden />Try again</Button></div>
      : !view ? <div role="status" aria-label="Loading the report" className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({length: 4}, (_, index) => <div key={index} className="h-28 animate-pulse rounded-xl border bg-card" />)}</div>
      : <>
        {view.simulated.available && <label className="flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground" data-testid="include-simulated">
      <input type="checkbox" className="size-4 accent-primary" checked={withSimulated} onChange={event => setWithSimulated(event.target.checked)} />
      Include simulated records (developer tools; {view.simulated.calls} calls, {view.simulated.meetings} meetings in this period). They are labelled SIMULATED and never count otherwise.</label>}
        {view.truncated && <p role="note" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">This period has more than 5,000 calls; the figures cover the latest 5,000. Choose a shorter period.</p>}
        <Reveal><section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <HubStat label="Outgoing attempts" value={view.totals.attempts} icon={PhoneOutgoing} tone="teal" detail={`${view.totals.answered} answered`}
            meter={answerRate !== null && <RatioBar percent={answerRate} label={`${answerRate}% answer rate`} />} />
          <HubStat label="Incoming calls" value={view.totals.incoming} icon={PhoneIncoming} tone="blue" detail={`${view.totals.missed} missed`}
            meter={view.totals.incoming > 0 && <RatioBar percent={view.totals.missed / view.totals.incoming * 100} label={`${Math.round(view.totals.missed / view.totals.incoming * 100)}% missed`} tone="rose" />} />
          <HubStat label="Conversations" value={view.totals.conversations} icon={MessagesSquare} tone="violet" detail="Answered calls with an outcome recorded" />
          <HubStat label="Meetings held" value={view.meetings.held} icon={CalendarCheck} tone="green" detail={`${view.meetings.scheduled} scheduled · ${view.meetings.noShow} not attended · ${view.meetings.cancelled} cancelled`}
            meter={meetingsTotal > 0 && <RatioBar percent={view.meetings.held / meetingsTotal * 100} label={`${Math.round(view.meetings.held / meetingsTotal * 100)}% held`} />} />
        </section></Reveal>
        <p className="text-xs text-muted-foreground">
          Average answered call: <span className="font-medium text-foreground">{view.totals.averageAnsweredSeconds === null ? "—" : formatDuration(view.totals.averageAnsweredSeconds)}</span>. Call length is shown for context only; it is not a measure of quality.
          {" "}{view.manualCalls} of {view.totals.attempts + view.totals.incoming + view.totals.inProgress} calls were logged manually by agents.
        </p>
        <Reveal index={1}><DashboardCard title="By agent" icon={UsersRound} description="Calls the agent made or took, and meetings they organized." contentClassName="px-0">
          {view.byAgent.length ? <div className="overflow-x-auto"><Table aria-label="Report by agent"><TableHeader><TableRow className="hover:bg-transparent">
            <TableHead className="pl-5">Agent</TableHead><TableHead className="text-right">Attempts</TableHead><TableHead className="text-right">Answered</TableHead><TableHead className="min-w-36">Answer rate</TableHead>
            <TableHead className="text-right">Incoming</TableHead><TableHead className="text-right">Missed</TableHead><TableHead className="text-right">Conversations</TableHead>
            <TableHead className="text-right">Interested</TableHead><TableHead className="text-right">Viewing requests</TableHead><TableHead className="pr-5 text-right">Meetings held</TableHead>
          </TableRow></TableHeader><TableBody>{view.byAgent.map(row => <TableRow key={row.agentId}>
            <TableCell className="max-w-56 pl-5"><AgentName name={row.agentName} /></TableCell><TableCell className="text-right tabular-nums">{row.attempts}</TableCell><TableCell className="text-right tabular-nums">{row.answered}</TableCell>
            <TableCell>{row.answerRate === null ? <span className="text-muted-foreground">—</span> : <RatioBar percent={row.answerRate} label={`${row.answerRate}%`} />}</TableCell><TableCell className="text-right tabular-nums">{row.incoming}</TableCell>
            <TableCell className={cn("text-right tabular-nums", row.missed > 0 && "font-medium text-(--tile-rose-fg)")}>{row.missed}</TableCell><TableCell className="text-right tabular-nums">{row.conversations}</TableCell>
            <TableCell className="text-right tabular-nums">{row.interested}</TableCell><TableCell className="text-right tabular-nums">{row.viewingRequested}</TableCell><TableCell className="pr-5 text-right tabular-nums">{row.meetings.held}</TableCell>
          </TableRow>)}</TableBody></Table></div> : <div className="px-5"><SectionEmpty>No calls or meetings in this period.</SectionEmpty></div>}
        </DashboardCard></Reveal>
        <Reveal index={2}><DashboardCard title="Recorded outcomes" description="What agents recorded on answered calls. An outcome is not a sale.">
          {outcomes.length ? <RankedList rows={outcomes.map(item => ({label: CALL_OUTCOME_LABELS[item.outcome], count: item.count}))} total={outcomeTotal} unit="calls" />
            : <SectionEmpty>No outcomes recorded in this period.</SectionEmpty>}
        </DashboardCard></Reveal>
      </>}
  </div></DashboardMotion>;
}
