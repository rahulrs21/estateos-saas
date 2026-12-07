"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react";
import { ArrowDownToLine, CalendarClock, ExternalLink, Flag, Inbox, Loader2, LockKeyhole, MapPin, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { leadRequest } from "../client";
import { LeadChannelTag } from "./lead-source";
import { leadBudget } from "../presentation";
import type { LeadListData, LeadRecord, LeadStatus } from "../types";
import { STATUS_DOTS } from "./lead-filter-bar";
import { formatLeadDate, LeadAvatar } from "./lead-ui";
import { useClientNow } from "./use-client-now";

type Stage = LeadListData["pipelines"][number]["stages"][number] & { pipelineId: string; pipelineName: string };
type Move = { id: string; stage: Stage };
const terminal = (lead: LeadRecord) => ["WON", "LOST", "CONVERTED"].includes(lead.status) || (lead.pipelineStage && lead.pipelineStage.stageType !== "OPEN");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** The column's pipeline value: each lead's top budget, when the column uses one currency. */
function columnValue(leads: LeadRecord[]) {
  const values = leads.map(lead => ({ amount: lead.budgetMax ?? lead.budgetMin, currency: lead.currency || "AED" })).filter(row => row.amount != null);
  if (!values.length || new Set(values.map(row => row.currency)).size > 1) return null;
  return `${values[0].currency} ${compact.format(values.reduce((sum, row) => sum + (row.amount ?? 0), 0))}`;
}

/** A card's budget in a narrow column: "AED 1.2M–1.7M"; the full figures are in its tooltip. */
function shortBudget(lead: LeadRecord) {
  const currency = lead.currency || "AED";
  if (lead.budgetMin != null && lead.budgetMax != null) return `${currency} ${compact.format(lead.budgetMin)}–${compact.format(lead.budgetMax)}`;
  if (lead.budgetMin != null) return `${currency} ${compact.format(lead.budgetMin)}+`;
  return lead.budgetMax != null ? `Up to ${currency} ${compact.format(lead.budgetMax)}` : "";
}

const spring = { type: "spring", stiffness: 520, damping: 40, mass: 0.7 } as const;
const ease = [0.22, 1, 0.36, 1] as const;

/**
 * The board fills the rest of the screen and each column scrolls on its own, so the
 * page never grows with the busiest stage. On phones (filters stack above the board)
 * it fills the screen between the sticky header and the tab bar once scrolled to.
 * On larger screens the columns share the width, so every stage is in view.
 */
function useBoardHeight(deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const board = ref.current;
      if (!board) return;
      const top = board.getBoundingClientRect().top + window.scrollY;
      const viewport = window.innerHeight;
      const phone = window.matchMedia("(max-width: 767px)").matches;
      // Below the board: its own padding, the page-number row under it, the card edge
      // and the page gutter (desktop), or the fixed tab bar (phones).
      const pager = document.querySelector<HTMLElement>('nav[aria-label="Lead list pagination"]')?.offsetHeight ?? 46;
      const fit = viewport - top - (phone ? 96 : 8 + pager + 1 + 20);
      const floor = phone ? viewport - 56 - 56 - 40 : 440;
      setHeight(Math.round(Math.max(fit, floor, 320)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return [ref, height] as const;
}

/** Only a loaded authorized card can move; server policies remain authoritative. */
export function LeadsKanban({ data }: { data: LeadListData }) {
  const router = useRouter();
  const now = useClientNow();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overStageId, setOverStageId] = useState<string | null>(null);
  // Cards fade in once when the board opens; after that, only moves animate.
  const [introDone, setIntroDone] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setIntroDone(true), 700); return () => clearTimeout(timer); }, []);
  const inFlight = useRef(false);
  // The card that just landed in a new column gets a brief highlight so the eye can follow it.
  const [arrivedId, setArrivedId] = useState<string | null>(null);
  useEffect(() => { if (!arrivedId) return; const timer = setTimeout(() => setArrivedId(null), 1600); return () => clearTimeout(timer); }, [arrivedId]);
  const [boardRef, boardHeight] = useBoardHeight([error]);
  const [optimisticLeads, optimisticMove] = useOptimistic(data.leads, (leads: LeadRecord[], move: Move) => leads.map(lead => lead.id === move.id ? {
    ...lead, pipelineStageId: move.stage.id, status: move.stage.status as LeadStatus,
    pipelineStage: { ...move.stage },
  } : lead));
  const stages: Stage[] = data.pipelines.flatMap(pipeline => pipeline.stages.map(stage => ({ ...stage, pipelineId: pipeline.id, pipelineName: pipeline.name })));
  const knownStages = new Set(stages.map(stage => `${stage.pipelineId}:${stage.id}`));
  const legacyLeads = optimisticLeads.filter(lead => !lead.pipelineStageId || !knownStages.has(`${lead.pipelineId}:${lead.pipelineStageId}`));
  const canMove = (lead: LeadRecord) => !lead.archivedAt && !terminal(lead) && !!lead.pipelineId && !!lead.pipelineStageId && stages.some(stage => stage.pipelineId === lead.pipelineId && stage.id === lead.pipelineStageId);

  function moveLead(leadId: string, stageId: string) {
    if (inFlight.current) return;
    const lead = optimisticLeads.find(item => item.id === leadId);
    const stage = stages.find(item => item.id === stageId && item.pipelineId === lead?.pipelineId);
    if (!lead || !stage || !canMove(lead) || lead.pipelineId !== stage.pipelineId || lead.pipelineStageId === stageId) return;
    inFlight.current = true;
    setError(""); setDraggedId(null); setOverStageId(null);
    startTransition(async () => {
      optimisticMove({ id: leadId, stage });
      setArrivedId(leadId);
      setAnnouncement(`Saving ${lead.fullName} in ${stage.name}.`);
      try {
        await leadRequest(`/api/leads/${leadId}/stage`, "POST", { pipelineStageId: stageId }, data.organization.id);
        setAnnouncement(`${lead.fullName} moved to ${stage.name}.`);
        toast.success(`${lead.fullName} moved to ${stage.name}.`);
        router.refresh();
      } catch (failure) {
        const message = failure instanceof Error ? failure.message : "The stage could not be changed.";
        setError(message);
        setArrivedId(null);
        setAnnouncement(`The change for ${lead.fullName} was not saved. Its previous stage has been restored.`);
        toast.error(message);
      } finally { inFlight.current = false; }
    });
  }

  function drop(event: DragEvent, stage: Stage) {
    event.preventDefault();
    const id = event.dataTransfer.getData("application/x-estateos-lead");
    if (id && id === draggedId) moveLead(id, stage.id);
    setDraggedId(null); setOverStageId(null);
  }

  function card(lead: LeadRecord, index: number, accent?: string) {
    const movable = canMove(lead);
    const agent = lead.assignedMembership?.userProfile?.displayName || lead.assignedMembership?.email;
    const overdue = !!lead.followUpAt && now > 0 && new Date(lead.followUpAt).getTime() < now;
    const hasBudget = lead.budgetMin != null || lead.budgetMax != null;
    const place = lead.preferredLocation || lead.propertyInterest;
    const dragging = draggedId === lead.id;
    // Animate only real moves (a new column or position), not shifts of the page around the board.
    return <motion.div key={lead.id} layout="position" layoutId={`lead-card-${lead.id}`} layoutDependency={`${lead.pipelineStageId}:${index}`} transition={spring}
      initial={introDone ? false : { opacity: 0, y: 8 }} animate={{ opacity: dragging ? 0.4 : 1, y: 0, scale: dragging ? 0.97 : 1 }}
      {...(!introDone && { transition: { ...spring, opacity: { duration: 0.25, ease, delay: 0.08 + Math.min(index, 8) * 0.035 }, y: { duration: 0.3, ease, delay: 0.08 + Math.min(index, 8) * 0.035 } } })}>
      <article data-lead-id={lead.id} draggable={movable && !pending} onDragStart={event => {
        if (!movable || pending) { event.preventDefault(); return; }
        event.dataTransfer.setData("application/x-estateos-lead", lead.id);
        event.dataTransfer.effectAllowed = "move";
        setDraggedId(lead.id);
      }} onDragEnd={() => { setDraggedId(null); setOverStageId(null); }}
        className={cn("group relative overflow-hidden rounded-md border bg-card p-2 shadow-[0_1px_1px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow,translate] duration-200 hover:-translate-y-px hover:border-foreground/20 hover:shadow-[0_4px_12px_-4px_rgba(0,0,0,0.12)] dark:hover:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.5)]", movable && !pending && "cursor-grab active:cursor-grabbing")}>
        {/* Stage colour on the leading edge, shown on hover. */}
        {accent && <span className={cn("absolute inset-y-0 left-0 w-0.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100", accent)} aria-hidden="true" />}
        {arrivedId === lead.id && <motion.span className="pointer-events-none absolute inset-0 rounded-md bg-primary/[0.07] ring-1 ring-primary/50 ring-inset" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 1, delay: 0.45, ease: "easeOut" }} aria-hidden="true" />}
        <div className="flex items-start gap-1.5">
          <LeadAvatar name={lead.fullName} className="size-6 shrink-0 text-[10px]" />
          <div className="min-w-0 flex-1">
            <Link href={`/leads/${lead.id}`} draggable={false} className="block truncate text-[13px] leading-5 font-medium hover:underline">{lead.fullName}</Link>
            <p className="truncate text-[11px] text-muted-foreground">{lead.phone || lead.email || "No contact details"}</p>
          </div>
          {!movable && <span title={lead.archivedAt ? "Archived" : terminal(lead) ? "Final stage" : "Stage setup required"} className="mt-1 shrink-0 text-muted-foreground"><LockKeyhole className="size-3" aria-hidden="true" /><span className="sr-only">{lead.archivedAt ? "Archived" : terminal(lead) ? "Final stage" : "Stage setup required"}</span></span>}
          <DropdownMenu>
            <DropdownMenuTrigger data-testid="lead-move" disabled={pending} render={<Button variant="ghost" size="icon-xs" className="-mt-0.5 -mr-1 shrink-0 text-muted-foreground md:absolute md:top-1.5 md:right-1.5 md:m-0 md:bg-card md:shadow-xs md:ring-1 md:ring-border md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:data-[popup-open]:opacity-100" aria-label={`Actions for ${lead.fullName}`} />}>
              <MoreHorizontal aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem render={<Link href={`/leads/${lead.id}`} />}><ExternalLink aria-hidden="true" />Open lead</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>{movable ? "Move to stage" : lead.archivedAt ? "Archived leads cannot move" : terminal(lead) ? "Final stage reached" : "Open the lead to set its stage"}</DropdownMenuLabel>
                {movable && <DropdownMenuRadioGroup value={lead.pipelineStageId || ""} onValueChange={value => moveLead(lead.id, String(value))}>
                  {stages.filter(stage => stage.pipelineId === lead.pipelineId).map(stage => <DropdownMenuRadioItem key={stage.id} value={stage.id}>
                    <span className={cn("size-2 rounded-full", STATUS_DOTS[stage.status as keyof typeof STATUS_DOTS] ?? "bg-slate-400")} aria-hidden="true" />{stage.name}
                  </DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {/* Narrow columns: budget, place and channel each get their own short line. */}
        {(hasBudget || place || (lead.origin && lead.origin.channel !== "MANUAL")) && <div className="mt-1.5 space-y-0.5 pl-[30px] text-[11px]">
          {hasBudget && <p className="truncate font-medium tabular-nums" title={leadBudget(lead)}>{shortBudget(lead)}</p>}
          {place && <p className="flex min-w-0 items-center gap-1 text-muted-foreground" title={place}><MapPin className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{place}</span></p>}
          {lead.origin && lead.origin.channel !== "MANUAL" && <div className="[&_span]:text-[11px] [&_svg]:size-3" title={lead.origin.campaign ?? undefined}><LeadChannelTag origin={lead.origin} compact /></div>}
        </div>}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-border/60 pt-1.5 text-[11px] text-muted-foreground">
          <span className="flex min-w-0 flex-1 items-center gap-1">{agent ? <><LeadAvatar name={agent} className="size-4 shrink-0 border-0 text-[8px]" /><span className="truncate">{agent}</span></> : <span className="italic">Unassigned</span>}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            {(lead.priority === "HIGH" || lead.priority === "URGENT") && <span title={lead.priority === "URGENT" ? "Urgent" : "High priority"} className={cn("flex items-center gap-0.5", lead.priority === "URGENT" ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400")}><Flag className="size-3" aria-hidden="true" />{lead.priority === "URGENT" ? "Urgent" : "High"}</span>}
            {lead.followUpAt && <span title={overdue ? "Follow-up overdue" : "Follow-up"} className={cn("flex items-center gap-1", overdue && "font-medium text-red-600 dark:text-red-400")}><CalendarClock className="size-3" aria-hidden="true" /><time dateTime={lead.followUpAt}>{formatLeadDate(lead.followUpAt).replace(/ \d{4}$/, "")}</time>{overdue && <span className="sr-only">(overdue)</span>}</span>}
          </span>
        </div>
      </article>
    </motion.div>;
  }

  return <MotionConfig reducedMotion="user">
    <section aria-label="Lead Kanban pipeline" aria-busy={pending} className="relative p-2">
      {/* The how-to line sits in the page-number row under the board (#kanban-help), so the board starts higher. */}
      {pending && <span className="absolute bottom-4 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border bg-popover px-2.5 py-1 text-[11px] text-primary shadow-sm"><Loader2 className="size-3 animate-spin" aria-hidden="true" />Saving…</span>}
      {error && <p role="alert" className="mb-2 rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">{error} The previous stage has been restored.</p>}
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      {stages.length === 0 ? <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No active pipeline is available. Reload or contact your company administrator.</p> : <LayoutGroup>
        <motion.div ref={boardRef} layoutScroll tabIndex={0} role="region" aria-label="Pipeline columns. On narrow screens, scroll sideways to see every stage." aria-describedby="kanban-help"
          style={boardHeight ? { height: boardHeight } : undefined}
          className="thin-scrollbar flex h-[max(27.5rem,calc(100dvh-18rem))] snap-x snap-proximity scroll-px-0.5 gap-2 overflow-x-auto overflow-y-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring md:snap-none">
          {stages.map((stage, stageIndex) => {
            const columnLeads = optimisticLeads.filter(lead => lead.pipelineId === stage.pipelineId && lead.pipelineStageId === stage.id);
            const dragged = optimisticLeads.find(lead => lead.id === draggedId);
            const accepts = !pending && !!dragged && dragged.pipelineId === stage.pipelineId && dragged.pipelineStageId !== stage.id;
            const over = accepts && overStageId === stage.id;
            const value = columnValue(columnLeads);
            const dot = STATUS_DOTS[stage.status as keyof typeof STATUS_DOTS] ?? "bg-slate-400";
            return <motion.section key={`${stage.pipelineId}:${stage.id}`} data-stage-id={stage.id} aria-label={`${stage.name} stage`}
              initial={introDone ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease, delay: Math.min(stageIndex, 8) * 0.04 }}
              onDragOver={event => { if (accepts) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; if (overStageId !== stage.id) setOverStageId(stage.id); } }}
              onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverStageId(current => current === stage.id ? null : current); }}
              onDrop={event => drop(event, stage)}
              className={cn("relative flex h-full w-[min(82vw,272px)] shrink-0 snap-start flex-col overflow-hidden rounded-lg border border-transparent bg-muted/50 transition-[background-color,border-color,box-shadow] duration-200 md:w-auto md:min-w-40 md:flex-1 md:basis-0 dark:bg-muted/25",
                accepts && "border-dashed border-foreground/15", over && "border-solid border-primary/50 bg-primary/[0.06] shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_12%,transparent)] dark:bg-primary/[0.08]")}>
              <span className={cn("absolute inset-x-0 top-0 h-0.5 opacity-70", dot)} aria-hidden="true" />
              <header className="shrink-0 px-2.5 pt-2.5 pb-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden="true" />
                  <h3 className="min-w-0 truncate text-xs font-semibold" title={stage.name}>{stage.name}</h3>
                  <motion.span key={columnLeads.length} initial={introDone ? { scale: 1.35 } : false} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}
                    className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-background px-1.5 text-[10px] font-medium text-muted-foreground tabular-nums ring-1 ring-border dark:bg-card">{columnLeads.length}</motion.span>
                </div>
                {value && <p className="mt-0.5 truncate pl-3.5 text-[11px] text-muted-foreground tabular-nums" title="Sum of the leads' top budgets">{value}</p>}
              </header>
              {data.pipelines.length > 1 && <p className="-mt-1 mb-1.5 shrink-0 px-3 text-[10px] text-muted-foreground">{stage.pipelineName}</p>}
              <motion.div layoutScroll className="thin-scrollbar flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1 pb-1">
                <AnimatePresence initial={false}>
                  {over && <motion.div key="drop" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 52 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18, ease }}
                    className="flex shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-md border border-dashed border-primary/50 bg-card/60 text-[11px] font-medium text-primary">
                    <ArrowDownToLine className="size-3.5" aria-hidden="true" />Move to {stage.name}
                  </motion.div>}
                </AnimatePresence>
                {columnLeads.map((lead, index) => card(lead, index, dot))}
                {!columnLeads.length && !over && <div className={cn("flex shrink-0 flex-col items-center justify-center gap-1.5 rounded-md border border-dashed py-7 text-center text-[11px] text-muted-foreground/80 transition-colors", accepts ? "border-foreground/20" : "border-foreground/10")}>
                  <Inbox className="size-4 opacity-60" aria-hidden="true" />{accepts ? "Drop here" : "No leads"}
                </div>}
              </motion.div>
            </motion.section>;
          })}
          {legacyLeads.length > 0 && <section aria-label="Leads awaiting pipeline setup" className="flex h-full w-[min(82vw,272px)] shrink-0 snap-start flex-col overflow-hidden rounded-lg bg-muted/50 md:w-auto md:min-w-40 md:flex-1 md:basis-0 dark:bg-muted/25">
            <header className="flex shrink-0 items-center gap-1.5 px-2.5 pt-2.5 pb-1.5"><h3 className="min-w-0 truncate text-xs font-semibold">Awaiting stage setup</h3><span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-background px-1.5 text-[10px] font-medium text-muted-foreground tabular-nums ring-1 ring-border dark:bg-card">{legacyLeads.length}</span></header>
            <motion.div layoutScroll className="thin-scrollbar flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1.5 pb-1.5">{legacyLeads.map((lead, index) => card(lead, index))}</motion.div>
          </section>}
        </motion.div>
      </LayoutGroup>}
    </section>
  </MotionConfig>;
}
