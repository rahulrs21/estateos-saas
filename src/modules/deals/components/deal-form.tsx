"use client";

import { useId, useRef, useState, type FormEvent, type ReactElement } from "react";
import { useRouter } from "next/navigation";
import { House, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LeadField, LeadFormMessage, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { DEAL_TYPE_LABELS, DEAL_TYPES, formatPrice, priceInput, type DealType } from "../model";
import type { DealDetail, DealMember, LeadDealsData, PropertyChoice } from "../types";
import { createDealSchema, updateDealSchema } from "../validation";
import { priceLabel } from "./deal-ui";
import { useDealAction } from "./use-deal-action";

type Linked = { id: string; label: string; detail: string };

/** One field for both: pick a property from inventory, or keep what was typed when it is not there. */
function PropertyPicker({ id, linked, text, disabled, error, hint, onLink, onText }: { id: string; linked: Linked | null; text: string; disabled: boolean; error?: string; hint: string; onLink: (choice: PropertyChoice | null) => void; onText: (value: string) => void }) {
  const [choices, setChoices] = useState<PropertyChoice[]>([]);
  const [searched, setSearched] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(0);
  function search(value: string) {
    if (timer.current) clearTimeout(timer.current);
    const turn = ++latest.current;
    if (value.trim().length < 2) { setChoices([]); setSearched(false); return; }
    timer.current = setTimeout(async () => {
      try {
        const response = await fetch(`/api/deals/properties?search=${encodeURIComponent(value.trim())}`, { credentials: "same-origin", cache: "no-store" });
        const result = await response.json() as { data?: { properties: PropertyChoice[] } };
        // A slower, older answer never replaces a newer one. Without an answer, the typed name still works.
        if (turn === latest.current) { setChoices(result.data?.properties ?? []); setSearched(true); }
      } catch { if (turn === latest.current) { setChoices([]); setSearched(false); } }
    }, 250);
  }
  if (linked) return <LeadField id={id} label="Property *" error={error}>
    <div id={id} className="flex min-h-10 items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm"><House className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 flex-1 truncate font-medium">{linked.label}</span><span className="shrink-0 text-xs text-muted-foreground">{linked.detail}</span>
      {!disabled && <Button type="button" variant="ghost" size="icon-xs" aria-label="Choose another property" onClick={() => onLink(null)}><X aria-hidden="true" /></Button>}</div>
  </LeadField>;
  return <LeadField id={id} label="Property *" error={error} hint={searched && !choices.length ? "Nothing in your inventory matches, so the deal will use the name you typed." : hint}>
    <Input id={id} value={text} disabled={disabled} maxLength={200} autoComplete="off" placeholder="Reference, unit, project or community" className="h-10" aria-invalid={Boolean(error)} onChange={event => { onText(event.target.value); search(event.target.value); }} />
    {choices.length > 0 && <ul aria-label="Matching properties" className="max-h-44 divide-y overflow-y-auto rounded-lg border bg-popover">{choices.map(choice => <li key={choice.id}><button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none" onClick={() => { setChoices([]); setSearched(false); onLink(choice); }}>
      <span className="min-w-0 flex-1 truncate">{choice.label}</span><span className="shrink-0 text-xs text-muted-foreground">{choice.price ? `${formatPrice(choice.price)} · ` : ""}{choice.detail}</span></button></li>)}</ul>}
  </LeadField>;
}

type Props = { trigger: ReactElement; triggerContent: React.ReactNode; organizationId: string; administers: boolean; members: DealMember[] } & ({ lead: LeadDealsData; deal?: undefined } | { deal: DealDetail; lead?: undefined });

/** Creates a deal from a lead, or changes the terms of an open one. */
export function DealFormDialog({ trigger, triggerContent, organizationId, administers, members, lead, deal }: Props) {
  const router = useRouter(), id = useId();
  const [open, setOpen] = useState(false);
  const { run, pending, error, setError } = useDealAction(organizationId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const first = () => deal
    ? { type: deal.type, linked: deal.propertyId ? { id: deal.propertyId, label: deal.property, detail: "" } as Linked : null, text: deal.propertyText ?? "", price: priceInput(deal.price) }
    : { type: lead.suggestion.type, linked: lead.suggestion.property as Linked | null, text: "", price: lead.suggestion.price ? priceInput(lead.suggestion.price) : "" };
  const [form, setForm] = useState(first);
  // After Offer the property is reserved, so it and the kind of deal stay as they are.
  const locked = deal !== undefined && deal.stage !== "OFFER";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({}); setError("");
    const values = new FormData(event.currentTarget), text = (name: string) => String(values.get(name) ?? "");
    const terms = { type: form.type, propertyId: form.linked?.id ?? null, propertyText: form.linked ? null : form.text, price: form.price, deposit: text("deposit"), expectedCompletion: text("expectedCompletion"), notes: text("notes") };
    const body = deal ? { ...terms, revision: deal.revision } : { ...terms, leadId: lead.leadId, responsibleMembershipId: administers ? text("agent") || null : null };
    const checked = (deal ? updateDealSchema : createDealSchema).safeParse(body);
    if (!checked.success) {
      const problems: Record<string, string> = {};
      for (const issue of checked.error.issues) problems[String(issue.path[0] ?? "form")] ??= issue.message;
      setErrors(problems); setError("Check the highlighted fields and try again.");
      return;
    }
    const saved = await run<{ id: string }>(deal ? `/api/deals/${deal.id}` : "/api/deals", body, deal ? "Deal updated." : "Deal created.", deal ? "PATCH" : "POST");
    if (!saved) return;
    setOpen(false);
    if (!deal) router.push(`/deals/${saved.id}`);
  }

  return <Dialog open={open} onOpenChange={next => { if (!pending) { setOpen(next); setError(""); setErrors({}); if (next) setForm(first()); } }}>
    <DialogTrigger render={trigger}>{triggerContent}</DialogTrigger>
    <DialogContent showCloseButton={!pending} className="max-h-[92dvh] max-w-[calc(100%-1rem)] gap-5 overflow-y-auto p-5 sm:max-w-xl sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">{deal ? "Edit deal terms" : "Create deal"}</DialogTitle><DialogDescription>{deal ? `${deal.reference} for ${deal.client}` : `For ${lead.leadName}. ${lead.leadStatus === "WON" || lead.leadStatus === "CONVERTED" ? "The lead stays Won." : "The lead moves to Negotiation."}`}</DialogDescription></DialogHeader>
      <form onSubmit={submit} noValidate aria-busy={pending} className="space-y-4">
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <fieldset className="space-y-2"><legend className="text-xs font-medium">Kind of deal *</legend>
            <div className="grid gap-2 sm:grid-cols-3">{DEAL_TYPES.map(type => <label key={type} className={cn("flex min-h-10 cursor-pointer items-center justify-center rounded-lg border px-3 text-center text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50", form.type === type ? "border-primary bg-primary/5 font-medium text-primary" : "text-muted-foreground hover:bg-muted/50", locked && "cursor-not-allowed opacity-60")}>
              <input type="radio" name="type" value={type} checked={form.type === type} disabled={locked} onChange={() => setForm(current => ({ ...current, type: type as DealType }))} className="sr-only" />{DEAL_TYPE_LABELS[type]}</label>)}</div>
          </fieldset>
          <PropertyPicker id={`${id}-property`} linked={form.linked} text={form.text} disabled={locked} error={errors.propertyText ?? errors.propertyId} hint={locked ? "Move the deal back to Offer to change the property." : "Pick one from your inventory, or type the name."}
            onText={value => setForm(current => ({ ...current, text: value }))}
            onLink={choice => setForm(current => ({ ...current, linked: choice, price: choice?.price && !current.price ? priceInput(choice.price) : current.price }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <LeadField id={`${id}-price`} label={`${priceLabel(form.type)} (AED) *`} error={errors.price}><Input id={`${id}-price`} inputMode="decimal" className="h-10" placeholder="2,000,000" value={form.price} onChange={event => { const { value } = event.target; setForm(current => ({ ...current, price: value })); }} aria-invalid={Boolean(errors.price)} /></LeadField>
            <LeadField id={`${id}-deposit`} label="Deposit (AED)" error={errors.deposit}><Input id={`${id}-deposit`} name="deposit" inputMode="decimal" className="h-10" defaultValue={deal?.deposit ? priceInput(deal.deposit) : ""} aria-invalid={Boolean(errors.deposit)} /></LeadField>
            <LeadField id={`${id}-date`} label="Expected completion" error={errors.expectedCompletion}><Input id={`${id}-date`} name="expectedCompletion" type="date" className="h-10" defaultValue={deal?.expectedCompletion ?? ""} aria-invalid={Boolean(errors.expectedCompletion)} /></LeadField>
            {!deal && administers && <LeadField id={`${id}-agent`} label="Responsible agent"><select id={`${id}-agent`} name="agent" className={selectClassName} defaultValue={lead.suggestion.agentId}>{members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></LeadField>}
          </div>
          <LeadField id={`${id}-notes`} label="Notes" error={errors.notes}><textarea id={`${id}-notes`} name="notes" maxLength={4000} className={textareaClassName} defaultValue={deal?.notes ?? ""} placeholder="Payment terms, conditions of the offer" /></LeadField>
        </fieldset>
        <LeadFormMessage message={error} />
        <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={pending}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}{pending ? "Saving…" : deal ? "Save changes" : "Create deal"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
