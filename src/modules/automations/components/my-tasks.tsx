"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { AlertTriangle, ArrowUpRight, CalendarClock, CalendarDays, CalendarRange, Check, ClipboardList, Handshake, Hourglass, ListChecks, Loader2, RefreshCw, Search, UsersRound, Workflow, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { classifyDue, type AgendaDue } from "@/modules/dashboard/dashboard-model";
import { toneClass, type Tone } from "@/modules/dashboard/components/kpi-card";
import { dealReference } from "@/modules/deals/model";
import { LeadAvatar, leadStatusLabels } from "@/modules/leads/components/lead-ui";
import { automationsGet, automationsSend, errorMessage, type MyTasks } from "../client";

/*
 * My tasks: the member's pending lead follow-ups and work tasks (including
 * those workflows created), plus the team queue for managers. Completing a
 * follow-up uses the existing lead endpoint; both emit task.completed.
 * Tasks are grouped by when they are due, in the viewer's own time zone.
 */

type Kind = "FOLLOW_UP" | "WORK_TASK";
type LeadStatus = keyof typeof leadStatusLabels;
interface Row {
  key: string; kind: Kind; id: string; title: string; dueAt: string; due: AgendaDue;
  context: string; contextKind: "LEAD" | "LISTING" | "DEAL" | "TEAM"; href: string | null; queue: boolean;
  leadId?: string; leadStatus?: LeadStatus; fromWorkflow: boolean;
}

type DueFilter = "ALL" | AgendaDue;
type TypeFilter = "ALL" | Kind | "QUEUE";

const GROUPS: Array<{due: AgendaDue; label: string; short: string; tone: Tone; icon: ComponentType<{className?: string}>}> = [
  {due: "OVERDUE", label: "Overdue", short: "Overdue", tone: "rose", icon: AlertTriangle},
  {due: "TODAY", label: "Due today", short: "Today", tone: "amber", icon: CalendarClock},
  {due: "THIS_WEEK", label: "Next 7 days", short: "Next 7 days", tone: "blue", icon: CalendarRange},
  {due: "LATER", label: "Later", short: "Later", tone: "teal", icon: CalendarDays},
];
const EMPTY: Record<DueFilter, string> = {
  ALL: "No open tasks match these filters.", OVERDUE: "Nothing overdue.", TODAY: "Nothing due today.",
  THIS_WEEK: "Nothing due in the next 7 days.", LATER: "Nothing scheduled further ahead.",
};
const EASE = [0.2, 0, 0, 1] as const;
/** Desktop columns: complete · task · related to · type · due · open. */
const COLUMNS = "md:grid md:grid-cols-[1.25rem_minmax(0,2.2fr)_minmax(0,1.5fr)_8.5rem_10.5rem_2rem] md:items-center md:gap-4";

const viewerTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const timeFormat = new Intl.DateTimeFormat("en-US", {hour: "numeric", minute: "2-digit", hour12: true});
const dayFormat = new Intl.DateTimeFormat("en-AE", {weekday: "short", day: "numeric", month: "short"});

function toRows(data: MyTasks, now: Date, timeZone: string): Row[] {
  return [
    ...data.followUps.map((row): Row => ({key: `f-${row.id}`, kind: "FOLLOW_UP", id: row.id, title: row.title, dueAt: row.dueAt,
      due: classifyDue(row.dueAt, now, timeZone), context: row.lead?.fullName ?? "Lead", contextKind: "LEAD", href: `/leads/${row.leadId}`, queue: false,
      leadId: row.leadId, leadStatus: (row.lead?.status ?? undefined) as LeadStatus | undefined, fromWorkflow: false})),
    ...data.workTasks.map((row): Row => ({key: `w-${row.id}`, kind: "WORK_TASK", id: row.id, title: row.title, dueAt: row.dueAt,
      due: classifyDue(row.dueAt, now, timeZone),
      context: row.dealId ? `Deal ${dealReference(row.dealId)}` : row.listing ? `${row.listing.listingReference} · ${row.listing.title}` : "Team task", contextKind: row.dealId ? "DEAL" : row.listing ? "LISTING" : "TEAM",
      href: row.dealId ? `/deals/${row.dealId}` : row.listingId ? `/listings/${row.listingId}` : row.leadId ? `/leads/${row.leadId}` : null, queue: !row.assignedMembershipId, fromWorkflow: !!row.sourceExecutionId})),
  ].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt) || a.key.localeCompare(b.key));
}

/** "09:30" today; "Tue 18 Nov, 09:30" otherwise. */
function dueLabel(row: Row) {
  const date = new Date(row.dueAt);
  return row.due === "TODAY" ? `Today, ${timeFormat.format(date)}` : `${dayFormat.format(date)}, ${timeFormat.format(date)}`;
}

/** "6 days overdue", "in 45 min", "in 3 h", "in 2 days". */
function relativeDue(dueAt: string, now: number) {
  const diff = Date.parse(dueAt) - now;
  const minutes = Math.max(1, Math.floor(Math.abs(diff) / 60_000));
  const text = minutes < 60 ? `${minutes} min` : minutes < 1440 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 1440)} ${Math.floor(minutes / 1440) === 1 ? "day" : "days"}`;
  return diff < 0 ? `${text} overdue` : `in ${text}`;
}

export function MyTasksView({organizationId}: {organizationId: string}) {
  const [data, setData] = useState<(MyTasks & {loadedAt: number}) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [completing, setCompleting] = useState<ReadonlySet<string>>(new Set());
  const [dueFilter, setDueFilter] = useState<DueFilter>("ALL");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [query, setQuery] = useState("");

  const load = useCallback(() => automationsGet<MyTasks>("/api/tasks", "Your tasks could not be loaded.")
    .then(tasks => { setData({...tasks, loadedAt: Date.now()}); setError(null); }, cause => setError(errorMessage(cause, "Your tasks could not be loaded.")))
    .finally(() => setRefreshing(false)), []);
  useEffect(() => { void load(); }, [load]);
  const refresh = () => { setRefreshing(true); void load(); };

  const rows = useMemo(() => data ? toRows(data, new Date(data.loadedAt), viewerTimeZone()) : [], [data]);
  const hasQueue = rows.some(row => row.queue);
  const needle = query.trim().toLowerCase();
  const typed = rows.filter(row => (typeFilter === "ALL" || (typeFilter === "QUEUE" ? row.queue : row.kind === typeFilter))
    && (!needle || row.title.toLowerCase().includes(needle) || row.context.toLowerCase().includes(needle)));
  const visible = typed.filter(row => dueFilter === "ALL" || row.due === dueFilter);
  const filtered = dueFilter !== "ALL" || typeFilter !== "ALL" || !!needle;

  const complete = async (row: Row) => {
    setCompleting(current => new Set(current).add(row.key));
    try {
      if (row.kind === "FOLLOW_UP") await automationsSend(`/api/leads/${row.leadId}/follow-ups/${row.id}/complete`, organizationId, "POST", {}, "The follow-up could not be completed.");
      else await automationsSend(`/api/tasks/work/${row.id}/complete`, organizationId, "POST", {}, "The task could not be completed.");
      // Remove it locally so the row collapses at once; the list is then refreshed from the server.
      setData(current => current && {
        ...current,
        followUps: row.kind === "FOLLOW_UP" ? current.followUps.filter(item => item.id !== row.id) : current.followUps,
        workTasks: row.kind === "WORK_TASK" ? current.workTasks.filter(item => item.id !== row.id) : current.workTasks,
      });
      toast.success(`Completed: ${row.title}`);
      void load();
    } catch (cause) {
      toast.error(errorMessage(cause, "The task could not be completed."));
    } finally {
      setCompleting(current => { const next = new Set(current); next.delete(row.key); return next; });
    }
  };

  if (error && !data) return <EmptyState icon={AlertTriangle} title="Tasks could not be loaded" description={error}><Button variant="outline" onClick={refresh}>Try again</Button></EmptyState>;
  if (!data) return <TasksSkeleton />;

  return <MotionConfig reducedMotion="user">
    <section className="space-y-4" aria-labelledby="tasks-title">
      <h2 id="tasks-title" className="sr-only">Open tasks</h2>

      {/* Each summary card filters the list; choosing it again shows every task. */}
      <div role="group" aria-label="Filter by due date" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {GROUPS.map((group, index) => {
          const items = typed.filter(row => row.due === group.due);
          return <SummaryCard key={group.due} group={group} index={index} count={items.length} first={items[0]} now={data.loadedAt}
            active={dueFilter === group.due} onClick={() => setDueFilter(current => current === group.due ? "ALL" : group.due)} />;
        })}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div className="flex flex-col gap-2 border-b px-3 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <label className="relative w-full sm:w-64">
              <span className="sr-only">Search tasks</span>
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tasks, leads, listings or deals"
                className="h-8 w-full rounded-md border bg-background pr-2 pl-8 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50" />
            </label>
            <FilterGroup label="Filter by type" value={typeFilter} onChange={setTypeFilter} options={[
              {value: "ALL", label: "All types"}, {value: "FOLLOW_UP", label: "Follow-ups"}, {value: "WORK_TASK", label: "Work tasks"},
              ...(hasQueue ? [{value: "QUEUE" as const, label: "Team queue"}] : []),
            ]} />
            {dueFilter !== "ALL" && <button type="button" onClick={() => setDueFilter("ALL")}
              className="inline-flex h-7 items-center gap-1 rounded-full border bg-muted/50 pr-1.5 pl-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted">
              {GROUPS.find(group => group.due === dueFilter)?.label}<X className="size-3.5 text-muted-foreground" aria-hidden="true" /><span className="sr-only">Show all due dates</span>
            </button>}
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground" aria-live="polite"><span className="font-medium text-foreground tabular-nums">{visible.length}</span> of <span className="tabular-nums">{rows.length}</span> open</p>
            <Button size="sm" variant="ghost" onClick={refresh} disabled={refreshing} aria-label="Refresh tasks">
              <RefreshCw className={cn(refreshing && "animate-spin")} aria-hidden="true" /><span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>
        {error && <p role="alert" className="border-b bg-destructive/5 px-4 py-2 text-xs text-destructive">{error} Showing the last loaded list.</p>}

        {rows.length === 0
          ? <EmptyState icon={ListChecks} title="You're all caught up" description="Follow-ups you schedule and tasks that workflows create for you appear here." />
          : visible.length === 0
            ? <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <Search className="size-5 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">{EMPTY[dueFilter]}</p>
              {filtered && <Button size="sm" variant="outline" onClick={() => { setDueFilter("ALL"); setTypeFilter("ALL"); setQuery(""); }}>Clear filters</Button>}
            </div>
            : <div role="list" aria-label="Open tasks">
              <div aria-hidden="true" className={cn("hidden border-b bg-muted/30 px-4 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase", COLUMNS)}>
                <span /><span>Task</span><span>Related to</span><span>Type</span><span>Due</span><span />
              </div>
              {GROUPS.filter(group => dueFilter === "ALL" || dueFilter === group.due).map(group => {
                const items = visible.filter(row => row.due === group.due);
                if (!items.length) return null;
                return <div key={group.due} role="group" aria-label={`${group.label}, ${items.length}`}>
                  <div className="flex items-center gap-2 border-b bg-muted/20 px-4 py-1.5 text-xs font-semibold">
                    <span className={cn("size-2 rounded-full", group.tone === "rose" ? "bg-(--tile-rose-fg)" : group.tone === "amber" ? "bg-(--tile-amber-fg)" : group.tone === "blue" ? "bg-(--tile-blue-fg)" : "bg-(--tile-teal-fg)")} aria-hidden="true" />
                    <span className={cn(group.due === "OVERDUE" && "text-(--tile-rose-fg)")}>{group.label}</span>
                    <span className="rounded-full bg-muted px-1.5 text-[10px] font-medium text-muted-foreground tabular-nums">{items.length}</span>
                  </div>
                  <ul>
                    <AnimatePresence initial={false}>
                      {items.map(row => <TaskRow key={row.key} row={row} now={data.loadedAt} busy={completing.has(row.key)} onComplete={() => void complete(row)} />)}
                    </AnimatePresence>
                  </ul>
                </div>;
              })}
            </div>}
      </div>
    </section>
  </MotionConfig>;
}

function SummaryCard({group, index, count, first, now, active, onClick}: {group: (typeof GROUPS)[number]; index: number; count: number; first?: Row; now: number; active: boolean; onClick: () => void}) {
  const Icon = group.icon;
  const hint = !first ? (group.due === "OVERDUE" ? "Nothing overdue" : "Nothing due")
    : group.due === "OVERDUE" ? `Oldest ${relativeDue(first.dueAt, now)}`
    : group.due === "TODAY" ? `Next at ${timeFormat.format(new Date(first.dueAt))}`
    : `Next ${dayFormat.format(new Date(first.dueAt))}`;
  return <motion.button type="button" aria-pressed={active} onClick={onClick}
    initial={{opacity: 0, y: 8}} animate={{opacity: 1, y: 0}} transition={{duration: 0.35, delay: index * 0.05, ease: [0.16, 1, 0.3, 1]}}
    className={cn("flex items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-xs transition-[border-color,box-shadow,background-color] outline-none hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring sm:p-4",
      active && "border-primary/60 ring-1 ring-primary/40", group.due === "OVERDUE" && count > 0 && !active && "border-(--tile-rose-fg)/30")}>
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg sm:size-10", toneClass[group.tone])} aria-hidden="true"><Icon className="size-4.5" /></span>
    <span className="min-w-0">
      <span className="block text-xs font-medium text-muted-foreground">{group.label}</span>
      <span className="block text-xl leading-tight font-semibold tabular-nums sm:text-2xl">{count}</span>
      <span className={cn("block truncate text-[11px]", group.due === "OVERDUE" && count > 0 ? "text-(--tile-rose-fg)" : "text-muted-foreground")}>{hint}</span>
    </span>
  </motion.button>;
}

const TYPE_CHIP: Record<"FOLLOW_UP" | "WORK_TASK" | "QUEUE", {label: string; tone: Tone; icon: ComponentType<{className?: string}>}> = {
  FOLLOW_UP: {label: "Follow-up", tone: "teal", icon: CalendarClock},
  WORK_TASK: {label: "Work task", tone: "violet", icon: ClipboardList},
  QUEUE: {label: "Team queue", tone: "amber", icon: UsersRound},
};

function TaskRow({row, now, busy, onComplete}: {row: Row; now: number; busy: boolean; onComplete: () => void}) {
  const type = TYPE_CHIP[row.queue ? "QUEUE" : row.kind];
  const TypeIcon = type.icon;
  const overdue = row.due === "OVERDUE";
  return <motion.li layout="position" initial={{opacity: 0}} animate={{opacity: 1}}
    exit={{opacity: 0, height: 0, transition: {duration: 0.25, ease: EASE}}} transition={{duration: 0.15, ease: EASE}}
    className="overflow-hidden border-b last:border-b-0">
    <div className={cn("group relative flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/30", COLUMNS, busy && "bg-primary/[0.04]")}>
      {overdue && <span className="absolute inset-y-0 left-0 w-0.5 bg-(--tile-rose-fg)" aria-hidden="true" />}
      <button type="button" onClick={onComplete} disabled={busy} aria-label={`Complete ${row.title}`} title="Mark as done"
        className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-muted-foreground/45 transition-all md:mt-0",
          "hover:scale-110 hover:border-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default",
          busy && "scale-110 border-primary bg-primary")}>
        <motion.span initial={false} animate={busy ? {scale: 1, opacity: 1} : {scale: 0.6, opacity: 0}} transition={{type: "spring", stiffness: 600, damping: 26}} className="flex">
          <Check className="size-3 text-primary-foreground" strokeWidth={3} aria-hidden="true" />
        </motion.span>
      </button>

      <div className="min-w-0 flex-1">
        <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium md:flex-nowrap", busy && "text-muted-foreground line-through")}>
          {row.href ? <Link href={row.href} className="line-clamp-2 min-w-0 rounded break-words hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:line-clamp-1">{row.title}</Link> : <span className="line-clamp-2 min-w-0 break-words md:line-clamp-1">{row.title}</span>}
          {row.fromWorkflow && <span title="Created by a workflow" className="inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-px text-[10px] font-medium text-muted-foreground"><Workflow className="size-3" aria-hidden="true" />Workflow</span>}
        </p>
        {/* Phones: one line of context under the title. */}
        <p className="mt-0.5 flex min-w-0 items-center gap-x-1.5 text-xs text-muted-foreground md:hidden">
          <span className="shrink-0">{type.label}</span><span aria-hidden="true">·</span><span className="min-w-0 truncate">{row.context}</span>
        </p>
      </div>

      <div className="hidden min-w-0 items-center gap-2 md:flex">
        {row.contextKind === "LEAD" ? <LeadAvatar name={row.context} className="size-7 text-[10px]" />
          : <span className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-muted text-muted-foreground" aria-hidden="true">{row.contextKind === "DEAL" ? <Handshake className="size-3.5" /> : row.contextKind === "LISTING" ? <ClipboardList className="size-3.5" /> : <UsersRound className="size-3.5" />}</span>}
        <div className="min-w-0">
          <p className="truncate text-sm">{row.context}</p>
          {row.leadStatus && <p className="truncate text-[11px] text-muted-foreground">{leadStatusLabels[row.leadStatus] ?? row.leadStatus}</p>}
        </div>
      </div>

      <div className="hidden md:block">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium", toneClass[type.tone])}><TypeIcon className="size-3" />{type.label}</span>
      </div>

      <div className="shrink-0 text-right text-xs tabular-nums md:text-left">
        <time dateTime={row.dueAt} className={cn("block", overdue ? "font-medium text-(--tile-rose-fg)" : row.due === "TODAY" ? "font-medium text-foreground" : "text-muted-foreground")}>{dueLabel(row)}</time>
        {busy ? <span className="mt-0.5 inline-flex items-center gap-1 text-muted-foreground"><Loader2 className="size-3 animate-spin" aria-hidden="true" />Saving</span>
          : <span className={cn("mt-0.5 inline-flex items-center gap-1 text-[11px]", overdue ? "text-(--tile-rose-fg)/90" : "text-muted-foreground")}>
            {overdue ? <AlertTriangle className="size-3" aria-hidden="true" /> : <Hourglass className="size-3" aria-hidden="true" />}{relativeDue(row.dueAt, now)}
          </span>}
      </div>

      <div className="hidden justify-end md:flex">
        {row.href && <Link href={row.href} aria-label={`Open ${row.context}`} title="Open"
          className="flex size-7 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>}
      </div>
    </div>
  </motion.li>;
}

function FilterGroup<T extends string>({label, value, onChange, options}: {
  label: string; value: T; onChange: (value: T) => void; options: Array<{value: T; label: string}>;
}) {
  return <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-md border bg-muted/40 p-0.5 no-scrollbar">
    {options.map(option => {
      const active = option.value === value;
      return <button key={option.value} type="button" aria-pressed={active} onClick={() => onChange(option.value)}
        className={cn("relative inline-flex h-7 shrink-0 items-center rounded-[5px] px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          active && "text-foreground")}>
        {active && <motion.span layoutId={`${label}-active`} className="absolute inset-0 rounded-[5px] bg-background shadow-xs" transition={{duration: 0.2, ease: EASE}} aria-hidden="true" />}
        <span className="relative">{option.label}</span>
      </button>;
    })}
  </div>;
}

function TasksSkeleton() {
  return <div className="space-y-4" role="status" aria-label="Loading tasks">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map(item => <Skeleton key={item} className="h-20 rounded-xl" />)}</div>
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex gap-2 border-b px-3 py-2.5"><Skeleton className="h-8 w-64 rounded-md" /><Skeleton className="h-8 w-56 rounded-md" /></div>
      {[0, 1, 2, 3, 4].map(item => <div key={item} className="flex items-center gap-3 border-b px-4 py-3.5 last:border-b-0">
        <Skeleton className="size-5 rounded-full" />
        <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-56 max-w-full" /><Skeleton className="h-3 w-40 max-w-full" /></div>
        <Skeleton className="hidden h-6 w-24 rounded-full md:block" /><Skeleton className="h-8 w-28" />
      </div>)}
    </div>
  </div>;
}
