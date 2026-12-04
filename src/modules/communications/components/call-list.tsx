"use client";

import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Loader2, PhoneOff, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { communicationsGet, errorMessage } from "../client";
import { CALL_DIRECTION_LABELS, CALL_DIRECTIONS, CALL_OUTCOME_LABELS, CALL_OUTCOMES, CALL_STATUS_LABELS, CALL_STATUSES } from "../model";
import type { CallListView } from "../server/hub";
import { CallItem } from "./call-panel";

type Filters = {direction: string; callStatus: string; outcome: string; source: string; agent: string; from: string; to: string};
const EMPTY: Filters = {direction: "", callStatus: "", outcome: "", source: "", agent: "", from: "", to: ""};

const dayKey = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit"});
const dayTitle = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", weekday: "long", day: "numeric", month: "long", year: "numeric"});

/** "Today", "Yesterday" or the full Dubai date, judged against when the list was loaded. */
function dayLabel(value: string, now: number) {
  const key = dayKey.format(new Date(value));
  if (now > 0 && key === dayKey.format(new Date(now))) return "Today";
  if (now > 0 && key === dayKey.format(new Date(now - 86_400_000))) return "Yesterday";
  return dayTitle.format(new Date(value));
}

/** A compact filter: its name, then a native select or date field, in one bordered chip. */
function Chip({label, active, children}: {label: string; active: boolean; children: ReactNode}) {
  return <label className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-md border pl-2.5 text-xs transition-colors focus-within:ring-2 focus-within:ring-ring/50",
    active ? "border-primary/40 bg-primary/[0.06] text-foreground" : "bg-background text-muted-foreground hover:border-foreground/20")}>
    <span className="whitespace-nowrap">{label}</span>{children}
  </label>;
}
const control = "h-full max-w-48 min-w-0 cursor-pointer rounded-r-md bg-transparent pr-2 text-xs font-medium text-foreground outline-none field-sizing-content";

/** Filterable list of the calls the member may read, grouped by Dubai day. */
export function CallList({organizationId}: {organizationId: string}) {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [offset, setOffset] = useState(0);
  const [view, setView] = useState<CallListView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback((next: Filters, at: number) => {
    const query = new URLSearchParams(Object.entries(next).filter(([, value]) => value));
    if (at) query.set("offset", String(at));
    setLoading(true);
    return communicationsGet<CallListView>(`/api/communications/calls${query.size ? `?${query}` : ""}`, "Calls could not be loaded.")
      .then(result => { setView(result); setError(null); setOffset(at); setLoadedAt(Date.now()); }, problem => setError(errorMessage(problem, "Calls could not be loaded.")))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { void load(EMPTY, 0); }, [load]);
  const change = (key: keyof Filters, value: string) => { const next = {...filters, [key]: value}; setFilters(next); void load(next, 0); };
  const active = Object.values(filters).some(Boolean);

  const select = (key: keyof Filters, label: string, all: string, options: Array<[string, string]>) => <Chip label={label} active={!!filters[key]}>
    <select aria-label={label} className={control} value={filters[key]} onChange={event => change(key, event.target.value)}>
      <option value="">{all}</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select></Chip>;

  let lastDay = "";
  return <div className="overflow-hidden rounded-lg border bg-card">
    <div className="flex gap-2 overflow-x-auto border-b px-3 py-2.5 no-scrollbar sm:flex-wrap" role="search" aria-label="Filter calls">
      {select("direction", "Direction", "Any", CALL_DIRECTIONS.map(value => [value, CALL_DIRECTION_LABELS[value]]))}
      {select("callStatus", "Status", "Any", CALL_STATUSES.map(value => [value, CALL_STATUS_LABELS[value]]))}
      {select("outcome", "Outcome", "Any", CALL_OUTCOMES.map(value => [value, CALL_OUTCOME_LABELS[value]]))}
      {select("source", "Recorded by", "Anyone", [["MANUAL", "Logged manually"], ["PROVIDER", "Calling provider"]])}
      {view?.companyWide && select("agent", "Agent", "Everyone", view.agents.map(agent => [agent.id, agent.name]))}
      <Chip label="From" active={!!filters.from}><input aria-label="From (Dubai)" type="date" className={control} value={filters.from} onChange={event => change("from", event.target.value)} /></Chip>
      <Chip label="To" active={!!filters.to}><input aria-label="To (Dubai)" type="date" className={control} value={filters.to} onChange={event => change("to", event.target.value)} /></Chip>
      {active && <Button variant="ghost" size="sm" className="h-8 shrink-0 text-xs text-muted-foreground" onClick={() => { setFilters(EMPTY); void load(EMPTY, 0); }}><X aria-hidden="true" />Clear</Button>}
    </div>

    {error ? <div role="alert" className="space-y-3 p-6"><p className="text-sm text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => void load(filters, offset)}><RefreshCw aria-hidden="true" />Try again</Button></div>
      : !view ? <div role="status" aria-label="Loading calls" className="space-y-2 p-3">{Array.from({length: 4}, (_, index) => <div key={index} className="h-20 animate-pulse rounded-lg bg-muted/50" />)}</div>
      : <div className="p-3">
        <p className="mb-2 flex items-center gap-2 px-0.5 text-xs text-muted-foreground" aria-live="polite">
          {loading ? <><Loader2 className="size-3 animate-spin" aria-hidden="true" />Updating…</>
            : <span><span className="font-medium text-foreground tabular-nums">{view.total}</span> {view.total === 1 ? "call" : "calls"}{view.companyWide ? "" : " you may see (yours and those on your leads)"} · times in Dubai</span>}
        </p>
        {view.calls.length ? <ol className={cn("space-y-2 transition-opacity", loading && "opacity-60")} aria-label="Calls">{view.calls.map(call => {
          const day = dayLabel(call.startedAt, loadedAt);
          const heading = day !== lastDay;
          lastDay = day;
          return <Fragment key={call.id}>
            {heading && <li role="presentation" className="flex items-center gap-3 px-0.5 pt-2 pb-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase first:pt-0">{day}<span className="h-px flex-1 bg-border" aria-hidden="true" /></li>}
            <CallItem call={call} organizationId={organizationId} showLead onChanged={() => void load(filters, offset)} />
          </Fragment>;
        })}</ol>
          : <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-10 text-center">
            <PhoneOff className="size-5 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">{active ? "No calls match these filters" : "No calls yet"}</p>
            <p className="max-w-sm text-xs text-muted-foreground">{active ? "Change or clear the filters." : "Calls appear here when agents log them from a lead or contact, or when a verified provider reports them."}</p>
            {active && <Button variant="outline" size="sm" className="mt-1" onClick={() => { setFilters(EMPTY); void load(EMPTY, 0); }}>Clear filters</Button>}
          </div>}
      </div>}

    {view && (offset > 0 || view.hasMore) && <nav aria-label="Call pages" className="flex items-center justify-between gap-2 border-t px-3 py-2">
      <span className="text-xs text-muted-foreground tabular-nums">{offset + 1}–{Math.min(offset + view.pageSize, view.total)} of {view.total}</span>
      <div className="flex gap-1">
        <Button variant="outline" size="sm" className="h-7 text-xs" disabled={offset === 0 || loading} onClick={() => void load(filters, Math.max(0, offset - view.pageSize))}><ChevronLeft aria-hidden="true" />Newer</Button>
        <Button variant="outline" size="sm" className="h-7 text-xs" disabled={!view.hasMore || loading} onClick={() => void load(filters, offset + view.pageSize)}>Older<ChevronRight aria-hidden="true" /></Button>
      </div>
    </nav>}
  </div>;
}
