import Link from "next/link";
import { Handshake, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DEAL_STAGE_LABELS, DEAL_TYPE_LABELS, formatPrice } from "../model";
import type { DealCard, LeadDealsData } from "../types";
import { DealFormDialog } from "./deal-form";
import { ApprovalBadge, DealStatusBadge } from "./deal-ui";

const Rows = ({ deals, title }: { deals: DealCard[]; title: (deal: DealCard) => string }) => <ul className="divide-y">{deals.map(deal => <li key={deal.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 text-sm first:pt-0 last:pb-0">
  <div className="min-w-0"><Link href={`/deals/${deal.id}`} className="font-medium underline-offset-4 hover:underline">{title(deal)}</Link><p className="mt-0.5 text-xs text-muted-foreground">{deal.reference} · {DEAL_TYPE_LABELS[deal.type]} · {formatPrice(deal.price, deal.currency)} · {deal.agent}</p></div>
  <span className="flex items-center gap-2">{deal.winRequested && <ApprovalBadge />}{deal.status === "OPEN" ? <span className="text-xs text-muted-foreground">{DEAL_STAGE_LABELS[deal.stage]}</span> : <DealStatusBadge status={deal.status} />}</span></li>)}</ul>;

/** The deals card on a lead, with "Create deal". */
export function LeadDealsCard({ data }: { data: LeadDealsData }) {
  const won = data.leadStatus === "WON" || data.leadStatus === "CONVERTED";
  return <Card id="deals" className="scroll-mt-24 gap-4 py-4 shadow-xs ring-border" data-testid="lead-deals"><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-5 sm:px-6"><div className="flex items-center gap-2"><Handshake className="size-4 text-muted-foreground" aria-hidden="true" /><CardTitle role="heading" aria-level={2}>Deals</CardTitle></div>
    {!data.blocked && <DealFormDialog trigger={<Button size="sm" variant={data.deals.length ? "outline" : "default"} />} triggerContent={<><Plus aria-hidden="true" />Create deal</>} organizationId={data.organizationId} administers={data.administers} members={data.members} lead={data} />}</CardHeader>
    <CardContent className="px-5 sm:px-6">{data.deals.length ? <Rows deals={data.deals} title={deal => deal.property} /> : <p className="text-sm text-muted-foreground">{data.blocked ?? (won ? "This lead is Won but has no deal. Create one to record the property and price." : "Create a deal when the client makes an offer.")}</p>}</CardContent></Card>;
}
/** The deals on a property; nothing when there are none the person may open. */
export function PropertyDealsCard({ deals }: { deals: DealCard[] }) {
  if (!deals.length) return null;
  return <Card className="gap-4 py-4 shadow-xs ring-border" data-testid="property-deals"><CardHeader className="flex flex-row items-center gap-2 px-5"><Handshake className="size-4 text-muted-foreground" aria-hidden="true" /><CardTitle role="heading" aria-level={2}>Deals</CardTitle></CardHeader><CardContent className="px-5"><Rows deals={deals} title={deal => deal.client} /></CardContent></Card>;
}
