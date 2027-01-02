"use client";

import { useId, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LeadField, LeadFormMessage, selectClassName } from "@/modules/leads/components/lead-ui";
import { FEE_PAYER_LABELS, FEE_PAYERS, formatPercent, MAX_SHARES, percentInput, splitFee, type FeeAmounts, type FeePayer } from "../commission";
import { formatPrice, priceInput } from "../model";
import type { DealPageData, Fee } from "../types";
import { createFeeSchema, updateFeeSchema } from "../validation";
import { useDealAction } from "./use-deal-action";

type Row = { key: number; membershipId: string; percent: string };
type All = Extract<DealPageData["commission"], { view: "ALL" }>;
const Line = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => <div className={cn("flex justify-between gap-3", strong && "border-t pt-1.5 font-medium")}><dt className={strong ? "" : "text-muted-foreground"}>{label}</dt><dd className="tabular-nums">{formatPrice(value)}</dd></div>;

/** Adding or changing one fee, with the split worked out as you type. The server works it out again when it is saved. */
export function FeeDialog({ data, commission, fee, onClose }: { data: DealPageData; commission: All; fee: Fee | null; onClose: () => void }) {
  const { deal } = data, id = useId(), { run, pending, error, setError } = useDealAction(data.organizationId);
  const usual = (membershipId: string) => commission.usual[membershipId] === undefined ? "" : percentInput(commission.usual[membershipId]);
  const [form, setForm] = useState(() => ({
    payer: (fee?.payer ?? (deal.type === "RENTAL" ? "TENANT" : deal.type === "OFF_PLAN_SALE" ? "DEVELOPER" : "BUYER")) as FeePayer, basis: fee && fee.rateBps === null ? "AMOUNT" : "PERCENT",
    value: fee ? fee.rateBps === null ? priceInput(fee.amount) : percentInput(fee.rateBps) : "", partnerName: fee?.partnerName ?? "", partnerPercent: fee?.partnerBps ? percentInput(fee.partnerBps) : "",
    shares: (fee ? fee.shares.map((share, key) => ({ key, membershipId: share.membershipId, percent: percentInput(share.bps) })) : [{ key: 0, membershipId: deal.agentId, percent: usual(deal.agentId) }]) as Row[], reason: "",
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const setRow = (key: number, changes: Partial<Row>) => setForm(current => ({ ...current, shares: current.shares.map(row => row.key === key ? { ...row, ...changes } : row) }));
  // A colleague who left keeps their share, so they stay in the list of this fee.
  const people = [...data.members, ...(fee?.shares ?? []).filter(share => !data.members.some(member => member.id === share.membershipId)).map(share => ({ id: share.membershipId, name: `${share.name} (inactive)`, email: "" }))];
  const body = { payer: form.payer, basis: form.basis, value: form.value, partnerName: form.partnerName, partnerPercent: form.partnerPercent, shares: form.shares.map(({ membershipId, percent }) => ({ membershipId, percent })) };
  const checked = createFeeSchema.safeParse(body), vatBps = fee?.vatBps ?? commission.vatBps;
  const split: FeeAmounts | null = checked.success ? splitFee(deal.price, { ...checked.data.terms, vatBps }) : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setErrors({}); setError("");
    const request = fee ? { ...body, revision: fee.revision, reason: form.reason } : body, result = (fee ? updateFeeSchema : createFeeSchema).safeParse(request);
    if (!result.success) {
      const problems: Record<string, string> = {};
      for (const issue of result.error.issues) problems[String(issue.path[0] ?? "form")] ??= issue.message;
      setErrors(problems); setError("Check the highlighted fields and try again.");
      return;
    }
    if (await run(`/api/deals/${deal.id}/fees${fee ? `/${fee.id}` : ""}`, request, fee ? "Fee updated." : "Fee added.", fee ? "PATCH" : "POST")) onClose();
  }
  const free = people.filter(member => !form.shares.some(row => row.membershipId === member.id));
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent showCloseButton={!pending} className="max-h-[92dvh] max-w-[calc(100%-1rem)] gap-5 overflow-y-auto p-5 sm:max-w-xl sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">{fee ? "Edit fee" : "Add fee"}</DialogTitle><DialogDescription>{deal.reference} for {deal.client}, {formatPrice(deal.price, deal.currency)}{deal.type === "RENTAL" ? " a year" : ""}.</DialogDescription></DialogHeader>
      <form onSubmit={submit} noValidate aria-busy={pending} className="space-y-4">
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <LeadField id={`${id}-payer`} label="Paid by *" error={errors.payer}><select id={`${id}-payer`} value={form.payer} onChange={event => set({ payer: event.target.value as FeePayer })} className={selectClassName}>{FEE_PAYERS.map(payer => <option key={payer} value={payer}>{FEE_PAYER_LABELS[payer]}</option>)}</select></LeadField>
            <LeadField id={`${id}-basis`} label="Fee is a *"><select id={`${id}-basis`} value={form.basis} onChange={event => set({ basis: event.target.value, value: "" })} className={selectClassName}><option value="PERCENT">Percentage</option><option value="AMOUNT">Fixed amount</option></select></LeadField>
            <LeadField id={`${id}-value`} label={form.basis === "PERCENT" ? "Percentage *" : "Amount (AED) *"} error={errors.value}><Input id={`${id}-value`} inputMode="decimal" className="h-10" placeholder={form.basis === "PERCENT" ? "2" : "5,000"} value={form.value} onChange={event => set({ value: event.target.value })} aria-invalid={Boolean(errors.value)} /></LeadField>
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <LeadField id={`${id}-partner`} label="Partner broker" error={errors.partnerName}><Input id={`${id}-partner`} className="h-10" maxLength={160} placeholder="Leave empty if there is none" value={form.partnerName} onChange={event => set({ partnerName: event.target.value })} aria-invalid={Boolean(errors.partnerName)} /></LeadField>
            <LeadField id={`${id}-partner-percent`} label="Partner's share (%)" error={errors.partnerPercent}><Input id={`${id}-partner-percent`} inputMode="decimal" className="h-10" placeholder="0" value={form.partnerPercent} onChange={event => set({ partnerPercent: event.target.value })} aria-invalid={Boolean(errors.partnerPercent)} /></LeadField>
          </div>
          <fieldset className="space-y-2"><legend className="text-xs font-medium">Agents</legend>
            {form.shares.map((row, index) => <div key={row.key} className="flex items-center gap-2">
              <select aria-label={`Agent ${index + 1}`} value={row.membershipId} onChange={event => setRow(row.key, { membershipId: event.target.value, percent: usual(event.target.value) || row.percent })} className={cn(selectClassName, "min-w-0 flex-1")}>{people.filter(member => member.id === row.membershipId || free.includes(member)).map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select>
              <div className="relative w-28 shrink-0"><Input aria-label={`Share of agent ${index + 1} in percent`} inputMode="decimal" className="h-10 pr-7" placeholder="50" value={row.percent} onChange={event => setRow(row.key, { percent: event.target.value })} aria-invalid={Boolean(errors.shares)} /><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground" aria-hidden="true">%</span></div>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove agent ${index + 1}`} onClick={() => set({ shares: form.shares.filter(item => item.key !== row.key) })}><Trash2 aria-hidden="true" /></Button></div>)}
            {errors.shares && <p role="alert" className="text-xs text-destructive">{errors.shares}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Of what is left after the partner broker.</p>
              {form.shares.length < MAX_SHARES && free.length > 0 && <Button type="button" variant="outline" size="sm" onClick={() => set({ shares: [...form.shares, { key: Math.max(-1, ...form.shares.map(row => row.key)) + 1, membershipId: free[0].id, percent: usual(free[0].id) }] })}><Plus aria-hidden="true" />Add agent</Button>}</div>
          </fieldset>
          {split && <dl aria-label="Split" className="space-y-1.5 rounded-lg border bg-muted/30 px-4 py-3 text-sm">
            <Line label="Fee" value={split.fee} />{split.partner > 0 && <Line label={`${form.partnerName} (partner broker)`} value={split.partner} />}
            {split.shares.map(share => <Line key={share.membershipId} label={`${people.find(member => member.id === share.membershipId)?.name ?? "Agent"} (${formatPercent(share.bps)})`} value={share.amount} />)}
            <Line label="Agency keeps" value={split.agency} strong /><p className="text-xs text-muted-foreground">{vatBps ? `Plus ${formatPrice(split.vat)} VAT (${formatPercent(vatBps)}), which is not shared.` : "No VAT is added."}</p></dl>}
          {fee?.status === "RECEIVED" && <LeadField id={`${id}-reason`} label="Why are you changing a received fee? *"><Input id={`${id}-reason`} className="h-10" maxLength={500} value={form.reason} onChange={event => set({ reason: event.target.value })} /></LeadField>}
        </fieldset>
        <LeadFormMessage message={error} />
        <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}{fee ? "Save changes" : "Add fee"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
