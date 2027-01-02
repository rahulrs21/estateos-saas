"use client";

import { useId, useState, type FormEvent } from "react";
import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatLeadDate, LeadField, LeadFormMessage } from "@/modules/leads/components/lead-ui";
import { FEE_PAYER_LABELS, FEE_STATUS_LABELS, formatPercent, MAX_FEES, priceMoved, type FeeStatus } from "../commission";
import { formatPrice } from "../model";
import type { DealPageData, Fee, FeeShare } from "../types";
import { FeeStatusBadge, ShareStatusBadge } from "./commission-ui";
import { FeeDialog } from "./fee-form";
import { useDealAction } from "./use-deal-action";

type Step = { fee: Fee; to: FeeStatus | "REMOVE"; share?: undefined } | { fee: Fee; share: FeeShare; to: "DUE" | "PAID" };
/** Today in Dubai (UTC+4), the latest date a payment can have. */
const today = () => new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10);

/** The steps that record something: invoiced, received, paid, and taking one of them back. */
function StepDialog({ data, step, onClose }: { data: DealPageData; step: Step; onClose: () => void }) {
  const id = useId(), { run, pending, error } = useDealAction(data.organizationId), { fee, share, to } = step;
  const from = FEE_PAYER_LABELS[fee.payer].toLowerCase(), total = formatPrice(fee.amount + fee.vat);
  const back = share ? to === "DUE" : to === "EXPECTED" || (to === "INVOICED" && fee.status === "RECEIVED"), needsReason = share ? to === "DUE" : back && fee.status === "RECEIVED";
  const title = share ? to === "PAID" ? `Mark ${share.name}'s share as paid?` : `Change ${share.name}'s share back to due?` : to === "REMOVE" ? "Remove this fee?" : back ? `Change this fee back to ${FEE_STATUS_LABELS[to as FeeStatus].toLowerCase()}?` : `Mark this fee as ${FEE_STATUS_LABELS[to as FeeStatus].toLowerCase()}?`;
  const about = share ? `${formatPrice(share.amount)}. ${to === "PAID" ? "This only records the payment: EstateOS does not move money." : "It counts as money you still owe."}`
    : to === "REMOVE" ? `${formatPrice(fee.amount)} from the ${from}, with its agents' shares.` : `${total} from the ${from}${fee.vat ? ", including VAT" : ""}.${to === "RECEIVED" && fee.shares.length ? " The agents' shares become due." : back && fee.status === "RECEIVED" && fee.shares.length ? " The agents' shares are not due any more." : ""}`;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget), text = (name: string) => String(form.get(name) ?? "");
    const base = `/api/deals/${data.deal.id}/fees/${fee.id}`, body = { revision: fee.revision, status: to, date: text("date"), reason: text("reason") };
    const saved = to === "REMOVE" ? await run(`${base}/remove`, { revision: fee.revision }, "Fee removed.") : share ? await run(`${base}/shares/${share.id}`, body, "Share updated.") : await run(`${base}/status`, { ...body, invoiceReference: text("invoice") }, "Fee updated.");
    if (saved) onClose();
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}><DialogContent showCloseButton={!pending} className="max-w-[calc(100%-1rem)] gap-4 p-5 sm:max-w-md sm:p-6">
    <DialogHeader className="pr-6"><DialogTitle className="text-lg">{title}</DialogTitle><DialogDescription>{about}</DialogDescription></DialogHeader>
    <form onSubmit={submit} aria-busy={pending} className="space-y-4">
      {!back && to !== "REMOVE" && <LeadField id={`${id}-date`} label={to === "INVOICED" ? "Invoice date" : to === "PAID" ? "Paid on" : "Received on"}><Input id={`${id}-date`} name="date" type="date" required max={today()} defaultValue={today()} className="h-10" /></LeadField>}
      {!share && !back && to !== "REMOVE" && <LeadField id={`${id}-invoice`} label="Invoice number"><Input id={`${id}-invoice`} name="invoice" maxLength={80} defaultValue={fee.invoiceReference ?? ""} className="h-10" /></LeadField>}
      {needsReason && <LeadField id={`${id}-reason`} label="Reason *"><Input id={`${id}-reason`} name="reason" required maxLength={500} className="h-10" /></LeadField>}
      <LeadFormMessage message={error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button><Button type="submit" variant={to === "REMOVE" ? "destructive" : "default"} disabled={pending}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}{to === "REMOVE" ? "Remove fee" : "Save"}</Button></div>
    </form></DialogContent></Dialog>;
}

const Row = ({ label, value }: { label: string; value: string }) => <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="text-right tabular-nums">{value}</dd></div>;

export function CommissionCard({ data }: { data: DealPageData }) {
  const { commission, deal } = data;
  const [editing, setEditing] = useState<Fee | "NEW" | null>(null), [step, setStep] = useState<Step | null>(null);
  if (commission.view === "OWN") return <Card className="gap-4 py-4 shadow-xs ring-border"><CardHeader className="px-5"><CardTitle role="heading" aria-level={2}>Your commission</CardTitle></CardHeader><CardContent className="px-5">
    {commission.shares.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is recorded for you on this deal yet.</p>
      : <ul className="divide-y text-sm">{commission.shares.map(share => <li key={share.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"><span className="font-medium tabular-nums">{formatPrice(share.amount, deal.currency)}</span><span className="flex items-center gap-2 text-xs text-muted-foreground">{share.paidOn && formatLeadDate(share.paidOn)}<ShareStatusBadge status={share.status} /></span></li>)}</ul>}</CardContent></Card>;
  const { fees, changes } = commission;
  return <Card className="gap-4 py-4 shadow-xs ring-border">
    <CardHeader className="flex flex-row items-center justify-between gap-3 px-5"><CardTitle role="heading" aria-level={2}>Commission</CardTitle>{fees.length < MAX_FEES && <Button variant="outline" size="sm" onClick={() => setEditing("NEW")}><Plus aria-hidden="true" />Add fee</Button>}</CardHeader>
    <CardContent className="px-5">
      {fees.length === 0 && <p className="text-sm text-muted-foreground">No fee yet. Add who pays it, and EstateOS works out each share.</p>}
      <ul className="divide-y">{fees.map(fee => {
        const paid = fee.shares.some(share => share.status === "PAID"), name = `fee from the ${FEE_PAYER_LABELS[fee.payer].toLowerCase()}`;
        return <li key={fee.id} aria-label={`Fee from the ${FEE_PAYER_LABELS[fee.payer].toLowerCase()}`} className="space-y-3 py-4 text-sm first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium">{FEE_PAYER_LABELS[fee.payer]} pays <span className="tabular-nums">{formatPrice(fee.amount)}</span></p><p className="mt-0.5 text-xs text-muted-foreground">{fee.rateBps === null ? "Fixed amount" : `${formatPercent(fee.rateBps)} of ${formatPrice(fee.base)}`}</p></div><FeeStatusBadge status={fee.status} /></div>
          {priceMoved(fee, deal.price) && <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">The deal is now {formatPrice(deal.price)}. Edit and save this fee to work it out again.</p>}
          <dl className="space-y-1.5">
            {fee.vat > 0 && <Row label={`VAT (${formatPercent(fee.vatBps)}), on top`} value={formatPrice(fee.vat)} />}
            {fee.partner > 0 && <Row label={`${fee.partnerName} (${formatPercent(fee.partnerBps)})`} value={formatPrice(fee.partner)} />}
            {fee.shares.map(share => <div key={share.id} className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-muted-foreground">{share.name} ({formatPercent(share.bps)})
              {fee.status === "RECEIVED" && <button type="button" className="ml-2 text-xs font-medium text-primary underline-offset-4 hover:underline" aria-label={share.status === "PAID" ? `Undo paid for ${share.name}` : `Mark ${share.name} as paid`} onClick={() => setStep({ fee, share, to: share.status === "PAID" ? "DUE" : "PAID" })}>{share.status === "PAID" ? "Undo" : "Mark paid"}</button>}</dt>
              <dd className="flex shrink-0 items-center gap-2 tabular-nums">{formatPrice(share.amount)}<ShareStatusBadge status={share.status} /></dd></div>)}
            <Row label="Agency keeps" value={formatPrice(fee.agency)} /></dl>
          {(fee.invoiceReference || fee.invoicedOn || fee.receivedOn) && <p className="text-xs text-muted-foreground">{[fee.invoiceReference && `Invoice ${fee.invoiceReference}`, fee.invoicedOn && `invoiced ${formatLeadDate(fee.invoicedOn)}`, fee.receivedOn && `received ${formatLeadDate(fee.receivedOn)}`].filter(Boolean).join(" · ")}</p>}
          <div className="flex flex-wrap gap-2">
            {fee.status === "EXPECTED" && <Button size="sm" variant="outline" onClick={() => setStep({ fee, to: "INVOICED" })}>Mark invoiced</Button>}
            {fee.status !== "RECEIVED" && <Button size="sm" variant="outline" onClick={() => setStep({ fee, to: "RECEIVED" })}>Mark received</Button>}
            {fee.status !== "EXPECTED" && !paid && <Button size="sm" variant="ghost" onClick={() => setStep({ fee, to: fee.status === "RECEIVED" && fee.invoicedOn ? "INVOICED" : "EXPECTED" })}>Undo {FEE_STATUS_LABELS[fee.status].toLowerCase()}</Button>}
            {!paid && <Button size="icon-sm" variant="ghost" aria-label={`Edit ${name}`} onClick={() => setEditing(fee)}><Pencil aria-hidden="true" /></Button>}
            {fee.status === "EXPECTED" && <Button size="icon-sm" variant="ghost" aria-label={`Remove ${name}`} onClick={() => setStep({ fee, to: "REMOVE" })}><Trash2 aria-hidden="true" /></Button>}
          </div></li>;
      })}</ul>
      {changes.length > 0 && <details className="mt-4 border-t pt-3 text-xs"><summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Changes ({changes.length})</summary>
        <ol className="mt-2 divide-y" aria-label="Commission changes">{changes.map(change => <li key={change.id} className="py-2"><p>{change.text}</p>{change.reason && <p className="mt-0.5 break-words">Reason: {change.reason}</p>}<p className="mt-0.5 text-muted-foreground">{change.actor}, {formatLeadDate(change.createdAt, true)}</p></li>)}</ol></details>}
    </CardContent>
    {editing && <FeeDialog key={editing === "NEW" ? "new" : editing.revision} data={data} commission={commission} fee={editing === "NEW" ? null : editing} onClose={() => setEditing(null)} />}
    {step && <StepDialog data={data} step={step} onClose={() => setStep(null)} />}
  </Card>;
}
