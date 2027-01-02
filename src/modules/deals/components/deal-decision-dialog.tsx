"use client";

import { useId, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LeadField, LeadFormMessage, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { DEAL_LOST_LABELS, DEAL_LOST_REASONS, DEAL_STAGE_LABELS, formatPrice, lastStage } from "../model";
import type { DealCard } from "../types";
import { useDealAction } from "./use-deal-action";

export type Decision = "WIN" | "REQUEST" | "DECLINE" | "LOSE" | "REOPEN";
const TEXT: Record<Decision, { title: string; button: string; done: string }> = {
  WIN: { title: "Mark this deal won?", button: "Mark won", done: "Deal won." },
  REQUEST: { title: "Ask for approval?", button: "Ask for approval", done: "Your owners and administrators were told." },
  DECLINE: { title: "Decline this request?", button: "Decline", done: "The agent was told." },
  LOSE: { title: "The deal fell through?", button: "Close deal", done: "Deal closed." },
  REOPEN: { title: "Reopen this deal?", button: "Reopen", done: "Deal reopened." },
};

/** The decisions that need a second look: winning, asking for it, declining, falling through and reopening. */
export function DealDecisionDialog({ deal, decision, canLose = false, organizationId, onClose }: { deal: DealCard; decision: Decision; canLose?: boolean; organizationId: string; onClose: () => void }) {
  const id = useId(), { run, pending, error, missing } = useDealAction(organizationId), text = TEXT[decision];
  const about: Record<Decision, string> = {
    WIN: `${deal.reference} for ${deal.client}, ${formatPrice(deal.price, deal.currency)}. It moves to ${DEAL_STAGE_LABELS[lastStage(deal.type)]} and the lead becomes Won.${deal.propertyId ? ` The property becomes ${deal.type === "RENTAL" ? "Rented" : "Sold"}.` : ""}`,
    REQUEST: `An owner or administrator checks ${deal.reference} and marks it won.`,
    DECLINE: `${deal.agent} can carry on with ${deal.reference} and ask again.`,
    LOSE: `${deal.reference} for ${deal.client}. If it reserved a property, the property becomes Available again.`,
    REOPEN: deal.status === "WON" ? `${deal.reference} goes back one stage, and its property becomes Reserved again.` : `${deal.reference} starts again at Offer.`,
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget), note = String(form.get("note") ?? "");
    const approval = decision === "REQUEST" || decision === "DECLINE";
    const body = decision === "LOSE" ? { action: "LOSE", revision: deal.revision, reason: form.get("reason"), loseLead: form.get("loseLead") === "on", note }
      : decision === "DECLINE" || decision === "REOPEN" ? { action: decision, revision: deal.revision, note } : { action: decision, revision: deal.revision, ...(missing ? { acceptMissing: true } : {}) };
    if (await run(`/api/deals/${deal.id}/${approval ? "approval" : "move"}`, body, text.done)) onClose();
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent showCloseButton={!pending} className="max-w-[calc(100%-1rem)] gap-4 p-5 sm:max-w-md sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">{text.title}</DialogTitle><DialogDescription>{about[decision]}</DialogDescription></DialogHeader>
      <form onSubmit={submit} aria-busy={pending} className="space-y-4">
        {decision === "LOSE" && <LeadField id={`${id}-reason`} label="Reason *"><select id={`${id}-reason`} name="reason" required defaultValue="" className={selectClassName}><option value="" disabled>Choose a reason</option>{DEAL_LOST_REASONS.map(reason => <option key={reason} value={reason}>{DEAL_LOST_LABELS[reason]}</option>)}</select></LeadField>}
        {(decision === "LOSE" || decision === "DECLINE" || decision === "REOPEN") && <LeadField id={`${id}-note`} label={decision === "DECLINE" ? "What is missing?" : "Note"}><textarea id={`${id}-note`} name="note" maxLength={1000} className={textareaClassName} /></LeadField>}
        {decision === "LOSE" && canLose && <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="loseLead" className="mt-0.5 size-4 accent-primary" /><span>Also mark the lead as Lost<span className="block text-xs text-muted-foreground">Leave this off to keep working with {deal.client}.</span></span></label>}
        {missing && <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm">{missing} You can go on and add them later.</p>}
        <LeadFormMessage message={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button><Button type="submit" variant={decision === "LOSE" ? "destructive" : "default"} disabled={pending}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}{text.button}{missing && " anyway"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
