"use client";

import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Check, House, LoaderCircle, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatLeadDate, LeadField, LeadFormMessage, leadStatusLabels, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { DEAL_LOST_LABELS, DEAL_PARTY_LABELS, DEAL_PARTY_ROLES, DEAL_STAGE_LABELS, DEAL_TYPE_LABELS, describeEvent, formatPrice, lastStage, MAX_PARTIES, propertyStatusLabel, STAGES_BY_TYPE, type DealStage } from "../model";
import type { DealPageData } from "../types";
import { CommissionCard } from "./commission-card";
import { DealDecisionDialog, type Decision } from "./deal-decision-dialog";
import { DealFormDialog } from "./deal-form";
import { DocumentsCard } from "./documents-card";
import { MissingDocumentsDialog } from "./missing-documents-dialog";
import { DealStatusBadge, priceLabel, STAGE_DOTS } from "./deal-ui";
import { useDealAction } from "./use-deal-action";

const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => <Card className="gap-4 py-4 shadow-xs ring-border"><CardHeader className="flex flex-row items-center justify-between gap-3 px-5"><CardTitle role="heading" aria-level={2}>{title}</CardTitle>{action}</CardHeader><CardContent className="px-5">{children}</CardContent></Card>;
const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-medium break-words">{children}</dd></div>;

function Stages({ data, onFinish }: { data: DealPageData; onFinish: () => void }) {
  const { deal } = data, { run, pending, error, missing, setMissing } = useDealAction(data.organizationId);
  const [target, setTarget] = useState<DealStage | null>(null);
  const stages = STAGES_BY_TYPE[deal.type], current = stages.indexOf(deal.stage), open = deal.status === "OPEN" && deal.canEdit, final = lastStage(deal.type);
  const move = (stage: DealStage) => { if (stage === final) { onFinish(); return; } setTarget(stage); void run(`/api/deals/${deal.id}/move`, { action: "STAGE", revision: deal.revision, stage }, `Moved to ${DEAL_STAGE_LABELS[stage]}.`); };
  return <div className="space-y-3" aria-busy={pending}>
    <ol className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr" aria-label="Stages">{stages.map((stage, index) => {
      const done = deal.status === "WON" || index < current, here = deal.status === "OPEN" && index === current;
      return <li key={stage}><button type="button" aria-current={here ? "step" : undefined} disabled={!open || pending || here || (stage === final && (deal.stage === "OFFER" || (!data.administers && deal.winRequested)))} onClick={() => move(stage)}
        className={cn("flex min-h-10 w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors disabled:cursor-default", here ? "border-primary bg-primary/5 font-medium text-primary" : done ? "bg-muted/40" : "text-muted-foreground", open && !here && "enabled:hover:border-foreground/30 enabled:hover:text-foreground")}>
        {done ? <Check className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> : <span className={cn("size-2 shrink-0 rounded-full", here ? STAGE_DOTS[stage] : "bg-border")} aria-hidden="true" />}{DEAL_STAGE_LABELS[stage]}</button></li>;
    })}</ol>
    <LeadFormMessage message={error} />
    {missing && target && <MissingDocumentsDialog deal={deal} stage={target} message={missing} organizationId={data.organizationId} onClose={() => setMissing("")} />}
  </div>;
}

function Parties({ data }: { data: DealPageData }) {
  const { deal } = data, id = useId(), { run, pending, error, setError } = useDealAction(data.organizationId);
  const [adding, setAdding] = useState(false);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await run(`/api/deals/${deal.id}/parties`, Object.fromEntries(new FormData(event.currentTarget)), "Person added.")) setAdding(false);
  }
  return <Section title="People" action={deal.canEdit && !adding && deal.parties.length < MAX_PARTIES && <Button variant="outline" size="sm" onClick={() => { setError(""); setAdding(true); }}><Plus aria-hidden="true" />Add person</Button>}>
    <ul className="divide-y text-sm">
      <li className="flex items-center gap-3 pb-3"><UserRound className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{deal.client}</p><p className="truncate text-xs text-muted-foreground">{[deal.type === "RENTAL" ? "Client (tenant)" : "Client (buyer)", deal.lead.phone, deal.lead.email].filter(Boolean).join(" · ")}</p></div></li>
      {deal.parties.map(party => <li key={party.id} className="flex items-center gap-3 py-3"><UserRound className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{party.name}</p><p className="text-xs break-words text-muted-foreground">{[DEAL_PARTY_LABELS[party.role], party.company, party.phone, party.email].filter(Boolean).join(" · ")}</p></div>
        {deal.canEdit && <Button variant="ghost" size="icon-sm" disabled={pending} aria-label={`Remove ${party.name}`} onClick={() => void run(`/api/deals/${deal.id}/parties/${party.id}/remove`, {}, "Person removed.")}><Trash2 aria-hidden="true" /></Button>}</li>)}
    </ul>
    {adding && <form onSubmit={add} aria-busy={pending} className="mt-1 space-y-3 border-t pt-4"><div className="grid gap-3 sm:grid-cols-2">
      <LeadField id={`${id}-role`} label="Role *"><select id={`${id}-role`} name="role" className={selectClassName} defaultValue={deal.type === "RENTAL" ? "LANDLORD" : deal.type === "OFF_PLAN_SALE" ? "DEVELOPER" : "SELLER"}>{DEAL_PARTY_ROLES.map(role => <option key={role} value={role}>{DEAL_PARTY_LABELS[role]}</option>)}</select></LeadField>
      <LeadField id={`${id}-name`} label="Name *"><Input id={`${id}-name`} name="name" required minLength={2} maxLength={160} className="h-10" /></LeadField>
      <LeadField id={`${id}-company`} label="Company"><Input id={`${id}-company`} name="company" maxLength={160} className="h-10" /></LeadField>
      <LeadField id={`${id}-phone`} label="Phone"><Input id={`${id}-phone`} name="phone" type="tel" maxLength={32} className="h-10" /></LeadField>
      <LeadField id={`${id}-email`} label="Email"><Input id={`${id}-email`} name="email" type="email" maxLength={254} className="h-10" /></LeadField></div>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setAdding(false)}>Cancel</Button><Button type="submit" size="sm" disabled={pending}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}Add person</Button></div></form>}
    {error && <div className="mt-3"><LeadFormMessage message={error} /></div>}
  </Section>;
}

function History({ data }: { data: DealPageData }) {
  const { deal } = data, id = useId(), { run, pending, error } = useDealAction(data.organizationId);
  const [note, setNote] = useState("");
  return <Section title="History">
    {deal.canEdit && <form className="space-y-2" aria-busy={pending} onSubmit={event => { event.preventDefault(); void run(`/api/deals/${deal.id}/notes`, { note }, "Note added.").then(saved => { if (saved) setNote(""); }); }}>
      <label htmlFor={`${id}-note`} className="sr-only">Add a note</label>
      <textarea id={`${id}-note`} value={note} onChange={event => setNote(event.target.value)} maxLength={1000} placeholder="Add a note" className={cn(textareaClassName, "min-h-16")} />
      <div className="flex justify-end"><Button type="submit" size="sm" variant="outline" disabled={pending || !note.trim()}>Add note</Button></div><LeadFormMessage message={error} />
    </form>}
    <ol className={cn("divide-y", deal.canEdit && "mt-3")} aria-label="Deal history">{deal.events.map(event => { const { title, detail } = describeEvent(event); return <li key={event.id} className="py-3 text-sm"><div className="flex flex-wrap items-baseline justify-between gap-x-3"><p className="font-medium">{title}</p><time dateTime={event.createdAt} className="text-xs text-muted-foreground">{formatLeadDate(event.createdAt, true)}</time></div>
      {detail && <p className="mt-0.5 text-muted-foreground">{detail}</p>}{event.note && <p className="mt-1 break-words whitespace-pre-wrap">{event.note}</p>}<p className="mt-0.5 text-xs text-muted-foreground">{event.actor}</p></li>; })}</ol>
  </Section>;
}

export function DealDetailPage({ data }: { data: DealPageData }) {
  const { deal, administers, organizationId } = data, open = deal.status === "OPEN";
  const [decision, setDecision] = useState<Decision | null>(null);
  const agent = useDealAction(organizationId);
  const finish = () => setDecision(administers ? "WIN" : "REQUEST");
  return <div className="space-y-5">
    <Link href="/deals" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" aria-hidden="true" />Deals</Link>
    <header className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2.5"><h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{deal.client}</h1><DealStatusBadge status={deal.status} /></div>
        <p className="mt-1 text-sm text-muted-foreground">{deal.reference} · {DEAL_TYPE_LABELS[deal.type]} · {formatPrice(deal.price, deal.currency)}{deal.type === "RENTAL" ? " a year" : ""}</p></div>
      <div className="flex flex-wrap gap-2">{open && deal.canEdit ? <>
        <DealFormDialog trigger={<Button variant="outline" />} triggerContent={<><Pencil aria-hidden="true" />Edit terms</>} organizationId={organizationId} administers={administers} members={data.members} deal={deal} />
        <Button variant="outline" onClick={() => setDecision("LOSE")}>Fell through</Button>
        {deal.stage !== "OFFER" && (administers || !deal.winRequested) && <Button onClick={finish}>{administers ? "Mark won" : "Ask for approval"}</Button>}
      </> : administers && <Button variant="outline" onClick={() => setDecision("REOPEN")}>Reopen deal</Button>}</div>
    </header>
    {deal.winRequested && <div className="flex flex-col justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm sm:flex-row sm:items-center"><p>{administers ? `${deal.winRequestedBy ?? "The agent"} asked for this deal to be marked won.` : "Waiting for an owner or administrator to mark this deal won."}</p>{administers && <Button size="sm" variant="outline" onClick={() => setDecision("DECLINE")}>Decline</Button>}</div>}
    {deal.status === "LOST" && <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">Fell through at {DEAL_STAGE_LABELS[deal.stage]}{deal.lostReason ? `: ${DEAL_LOST_LABELS[deal.lostReason].toLowerCase()}` : ""}.</p>}
    <Stages key={deal.revision} data={data} onFinish={finish} />
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="space-y-5">
        <Section title="Terms"><dl className="grid gap-4 sm:grid-cols-3">
          <Fact label={priceLabel(deal.type)}>{formatPrice(deal.price, deal.currency)}</Fact><Fact label="Deposit">{deal.deposit === null ? "Not set" : formatPrice(deal.deposit, deal.currency)}</Fact><Fact label="Expected completion">{deal.expectedCompletion ? formatLeadDate(deal.expectedCompletion) : "Not set"}</Fact>
          {deal.notes && <div className="sm:col-span-3"><dt className="text-xs text-muted-foreground">Notes</dt><dd className="mt-1 text-sm break-words whitespace-pre-wrap">{deal.notes}</dd></div>}</dl></Section>
        <DocumentsCard data={data} />
        <Parties data={data} />
        <History data={data} />
      </div>
      <div className="space-y-5">
        <CommissionCard data={data} />
        <Section title="Property"><div className="flex items-start gap-3 text-sm"><House className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><div className="min-w-0"><p className="font-medium break-words">{deal.propertyId ? <Link href={`/properties/${deal.propertyId}`} className="underline-offset-4 hover:underline">{deal.property}</Link> : deal.property}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{!deal.propertyId ? "Typed in, so nothing in your inventory changes." : `${propertyStatusLabel(deal.propertyStatus ?? "")}${deal.propertyHeld && open ? ", held by this deal." : open ? ". It is reserved when the deal leaves Offer." : "."}`}</p></div></div></Section>
        <Section title="Lead"><div className="text-sm"><p className="font-medium">{deal.lead.canOpen ? <Link href={`/leads/${deal.leadId}`} className="underline-offset-4 hover:underline">{deal.client}</Link> : deal.client}</p><p className="mt-1 text-xs text-muted-foreground">{deal.lead.canOpen ? leadStatusLabels[deal.lead.status as keyof typeof leadStatusLabels] : "This lead belongs to a colleague."}</p></div></Section>
        <Section title="Responsible agent">{administers ? <div className="space-y-2" aria-busy={agent.pending}><label className="sr-only" htmlFor="deal-agent">Responsible agent</label>
          <select id="deal-agent" value={deal.agentId} disabled={agent.pending} className={selectClassName} onChange={event => void agent.run(`/api/deals/${deal.id}/agent`, { revision: deal.revision, membershipId: event.target.value }, "Responsible agent changed.", "PATCH")}>
            {!data.members.some(member => member.id === deal.agentId) && <option value={deal.agentId}>{deal.agent} (inactive)</option>}{data.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select><LeadFormMessage message={agent.error} /></div> : <p className="text-sm font-medium">{deal.agent}</p>}
          <p className="mt-3 text-xs text-muted-foreground">Created {formatLeadDate(deal.createdAt, true)} by {deal.createdBy}</p></Section>
      </div>
    </div>
    {decision && <DealDecisionDialog key={`${decision}-${deal.revision}`} deal={deal} decision={decision} canLose={deal.lead.canLose} organizationId={organizationId} onClose={() => setDecision(null)} />}
  </div>;
}
