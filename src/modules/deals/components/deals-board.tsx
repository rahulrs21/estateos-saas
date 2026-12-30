"use client";

import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, House, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { leadRequest, LeadRequestError } from "@/modules/leads/client";
import { formatLeadDate, LeadAvatar } from "@/modules/leads/components/lead-ui";
import { DEAL_STAGE_LABELS, formatPrice, lastStage, openStages, shortPrice, STAGES_BY_TYPE, type DealStage } from "../model";
import type { DealCard, DealsPageData } from "../types";
import { DOCUMENT_REFUSED_CODE } from "../documents";
import { DealDecisionDialog, type Decision } from "./deal-decision-dialog";
import { MissingDocumentsDialog } from "./missing-documents-dialog";
import { ApprovalBadge, STAGE_DOTS } from "./deal-ui";

const DRAG_TYPE = "application/x-estateos-deal";

/** One column per stage of the chosen kind of deal. The last column holds the deals won in the last 30 days. */
export function DealsBoard({ data }: { data: DealsPageData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState("");
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<DealStage | null>(null);
  const [decision, setDecision] = useState<{ deal: DealCard; decision: Decision } | null>(null);
  const [missing, setMissing] = useState<{ deal: DealCard; stage: DealStage; message: string } | null>(null);
  const saving = useRef(false);
  const [deals, moveNow] = useOptimistic(data.deals, (list: DealCard[], move: { id: string; stage: DealStage }) => list.map(deal => deal.id === move.id ? { ...deal, stage: move.stage, winRequested: false } : deal));
  const stages = STAGES_BY_TYPE[data.type], final = lastStage(data.type);

  /** Winning needs a decision, so dropping on the last column asks instead of moving. */
  const finish = (deal: DealCard) => {
    if (deal.stage === "OFFER") { toast.error("Move the deal past Offer first."); return; }
    if (!data.administers && deal.winRequested) { toast.info("You already asked for approval."); return; }
    setDecision({ deal, decision: data.administers ? "WIN" : "REQUEST" });
  };
  function move(deal: DealCard, stage: DealStage) {
    setDragged(null); setOver(null);
    if (saving.current || deal.status !== "OPEN" || deal.stage === stage) return;
    if (stage === final) { finish(deal); return; }
    saving.current = true;
    startTransition(async () => {
      moveNow({ id: deal.id, stage });
      try {
        await leadRequest(`/api/deals/${deal.id}/move`, "POST", { action: "STAGE", revision: deal.revision, stage }, data.organizationId);
        setAnnouncement(`${deal.client} moved to ${DEAL_STAGE_LABELS[stage]}.`);
        toast.success(`${deal.client} moved to ${DEAL_STAGE_LABELS[stage]}.`);
      } catch (failure) {
        if (failure instanceof LeadRequestError && failure.code === DOCUMENT_REFUSED_CODE) { setMissing({ deal, stage, message: failure.message }); return; }
        const message = failure instanceof Error ? failure.message : "The stage could not be changed.";
        setAnnouncement(`Not saved: ${message}`);
        toast.error(message);
      } finally { saving.current = false; router.refresh(); }
    });
  }

  const card = (deal: DealCard) => {
    const movable = deal.status === "OPEN";
    return <article key={deal.id} data-deal-id={deal.id} draggable={movable && !pending} onDragStart={event => { event.dataTransfer.setData(DRAG_TYPE, deal.id); event.dataTransfer.effectAllowed = "move"; setDragged(deal.id); }} onDragEnd={() => { setDragged(null); setOver(null); }}
      className={cn("rounded-lg border bg-card p-3 shadow-xs transition-[border-color,opacity] hover:border-foreground/20", movable && "cursor-grab active:cursor-grabbing", dragged === deal.id && "opacity-40")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1"><Link href={`/deals/${deal.id}`} draggable={false} className="block truncate text-sm font-medium hover:underline">{deal.client}</Link><p className="text-[11px] text-muted-foreground">{deal.reference}</p></div>
        <DropdownMenu>
          <DropdownMenuTrigger disabled={pending} render={<Button variant="ghost" size="icon-xs" className="-mt-0.5 -mr-1 text-muted-foreground" aria-label={`Actions for ${deal.reference}, ${deal.client}`} />}><MoreHorizontal aria-hidden="true" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem render={<Link href={`/deals/${deal.id}`} />}>Open deal</DropdownMenuItem>
            {movable && <><DropdownMenuSeparator /><DropdownMenuGroup><DropdownMenuLabel>Move to stage</DropdownMenuLabel>
              {openStages(data.type).filter(stage => stage !== deal.stage).map(stage => <DropdownMenuItem key={stage} onClick={() => move(deal, stage)}><span className={cn("size-2 rounded-full", STAGE_DOTS[stage])} aria-hidden="true" />{DEAL_STAGE_LABELS[stage]}</DropdownMenuItem>)}</DropdownMenuGroup>
              <DropdownMenuSeparator />
              {deal.stage !== "OFFER" && <DropdownMenuItem onClick={() => finish(deal)}>{data.administers ? "Mark won" : "Ask for approval to win"}</DropdownMenuItem>}
              <DropdownMenuItem onClick={() => setDecision({ deal, decision: "LOSE" })}>Fell through</DropdownMenuItem></>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="mt-2 text-sm font-semibold tabular-nums">{formatPrice(deal.price, deal.currency)}</p>
      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground" title={deal.property}><House className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{deal.property}</span></p>
      {deal.winRequested && <div className="mt-2"><ApprovalBadge /></div>}
      <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-[11px] text-muted-foreground"><span className="flex min-w-0 items-center gap-1.5"><LeadAvatar name={deal.agent} className="size-4 border-0 text-[8px]" /><span className="truncate">{deal.agent}</span></span>
        {deal.closedAt ? <span className="shrink-0">Won {formatLeadDate(deal.closedAt)}</span> : deal.expectedCompletion && <span className="flex shrink-0 items-center gap-1" title="Expected completion"><CalendarClock className="size-3" aria-hidden="true" />{formatLeadDate(deal.expectedCompletion)}</span>}</div>
    </article>;
  };

  return <section aria-label="Deals board" aria-busy={pending}>
    <p className="sr-only" role="status">{announcement}</p>
    <div className="flex snap-x gap-3 overflow-x-auto p-3 thin-scrollbar sm:snap-none">{stages.map(stage => {
      const inStage = deals.filter(deal => deal.stage === stage), total = inStage.reduce((sum, deal) => sum + deal.price, 0);
      return <div key={stage} data-stage={stage} className={cn("flex max-h-[70dvh] min-h-64 w-[80vw] shrink-0 snap-center flex-col rounded-lg border bg-muted/30 transition-colors sm:w-auto sm:min-w-56 sm:flex-1", over === stage && "border-primary/50 bg-primary/5")}
        onDragOver={event => { if (dragged) { event.preventDefault(); setOver(stage); } }} onDragLeave={() => setOver(current => current === stage ? null : current)}
        onDrop={event => { event.preventDefault(); const deal = deals.find(item => item.id === event.dataTransfer.getData(DRAG_TYPE)); if (deal) move(deal, stage); else { setDragged(null); setOver(null); } }}>
        <header className="flex items-center gap-2 border-b px-3 py-2.5"><span className={cn("size-2 shrink-0 rounded-full", STAGE_DOTS[stage])} aria-hidden="true" /><h2 className="min-w-0 truncate text-[13px] font-medium">{DEAL_STAGE_LABELS[stage]}</h2><span className="text-xs text-muted-foreground tabular-nums">{inStage.length}</span>{total > 0 && <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{shortPrice(total)}</span>}</header>
        <div className="flex-1 space-y-2 overflow-y-auto p-2 thin-scrollbar">{inStage.length ? inStage.map(card) : <p className="px-2 py-6 text-center text-xs text-muted-foreground">{stage === final ? "Nothing won in the last 30 days" : "No deals here"}</p>}</div>
      </div>;
    })}</div>
    {data.boardFull && <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">The board shows the 300 most recently changed open deals. Use the list to see all of them.</p>}
    {missing && <MissingDocumentsDialog {...missing} organizationId={data.organizationId} onClose={() => setMissing(null)} />}
    {decision && <DealDecisionDialog key={`${decision.deal.id}-${decision.decision}`} {...decision} organizationId={data.organizationId} onClose={() => setDecision(null)} />}
  </section>;
}
