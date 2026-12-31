"use client";

import { useId, type FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatLeadDate, fromDubaiDateTimeInput, toDubaiDateTimeInput } from "@/modules/leads/components/lead-ui";
import { moveViewingSchema } from "../model";
import { FormEnd, TimeFields } from "./calendar-form";
import { useCalendarAction } from "./use-calendar-action";

export interface MovableViewing { id: string; leadId: string; updatedAt: string; start: string; minutes: number; about: string }

/** A viewing's new time or length. Dragging on the calendar opens this with the new time filled in, so nothing moves by accident. */
export function MoveViewingDialog({ viewing, to, organizationId, onClose, onSaved }: { viewing: MovableViewing; to?: string; organizationId: string; onClose: () => void; onSaved?: () => void }) {
  const id = useId(), { run, pending, error, setError, clash, reset } = useCalendarAction(organizationId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = moveViewingSchema.safeParse({ scheduledAt: fromDubaiDateTimeInput(String(form.get("scheduledAt") ?? "")), durationMinutes: Number(form.get("durationMinutes")), expectedUpdatedAt: viewing.updatedAt, acceptClash: Boolean(clash) });
    if (!parsed.success) { setError(parsed.error.issues[0]!.message); return; }
    if (Date.parse(parsed.data.scheduledAt) === Date.parse(viewing.start) && parsed.data.durationMinutes === viewing.minutes) { onClose(); return; }
    if (await run(`/api/leads/${viewing.leadId}/viewings/${viewing.id}/move`, parsed.data, "Viewing moved.")) { onSaved?.(); onClose(); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent showCloseButton={!pending} className="max-w-[calc(100%-1rem)] gap-4 p-5 sm:max-w-lg sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">Change the time</DialogTitle><DialogDescription>{viewing.about}. Now {formatLeadDate(viewing.start, true)}, Dubai time.</DialogDescription></DialogHeader>
      <form onSubmit={submit} onChange={reset} aria-busy={pending} className="space-y-4">
        <TimeFields id={id} start={toDubaiDateTimeInput(to ?? viewing.start)} minutes={viewing.minutes} />
        <p className="text-xs leading-5 text-muted-foreground">A new time sets the client&apos;s confirmation back to awaiting. EstateOS doesn&apos;t tell the client, so please do.</p>
        <FormEnd clash={clash} error={error} pending={pending} save="Save new time" anyway="Move anyway" onCancel={onClose} />
      </form>
    </DialogContent>
  </Dialog>;
}
