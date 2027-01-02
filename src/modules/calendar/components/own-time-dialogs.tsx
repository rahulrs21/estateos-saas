"use client";

import { useId, useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { fromDubaiDateTimeInput, LeadField, toDubaiDateTimeInput } from "@/modules/leads/components/lead-ui";
import { busyBlockSchema, workingHoursSchema, type WorkingWeek } from "../model";
import { FormEnd } from "./calendar-form";
import { useCalendarAction } from "./use-calendar-action";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Time a person keeps for themselves. */
export function BusyTimeDialog({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const id = useId(), { run, pending, error, setError, clash, reset } = useCalendarAction(organizationId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget), time = (name: string) => fromDubaiDateTimeInput(String(form.get(name) ?? ""));
    const parsed = busyBlockSchema.safeParse({ title: String(form.get("title") ?? ""), startsAt: time("startsAt"), endsAt: time("endsAt") });
    if (!parsed.success) { setError(parsed.error.issues[0]!.message); return; }
    if (await run("/api/calendar/blocks", parsed.data, "Time blocked.")) onClose();
  }
  /** The end follows the start by an hour until it is chosen. */
  function follow(event: FormEvent<HTMLInputElement>) {
    const end = event.currentTarget.form?.elements.namedItem("endsAt"), start = Date.parse(fromDubaiDateTimeInput(event.currentTarget.value) ?? "");
    if (end instanceof HTMLInputElement && Number.isFinite(start) && (!end.value || Date.parse(fromDubaiDateTimeInput(end.value) ?? "") <= start)) end.value = toDubaiDateTimeInput(new Date(start + 3_600_000).toISOString());
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent showCloseButton={!pending} className="max-w-[calc(100%-1rem)] gap-4 p-5 sm:max-w-lg sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">Block time</DialogTitle><DialogDescription>Colleagues see only that you are busy. The title is for you.</DialogDescription></DialogHeader>
      <form onSubmit={submit} onChange={reset} aria-busy={pending} className="space-y-4">
        <LeadField id={`${id}-title`} label="Title (optional)"><Input id={`${id}-title`} name="title" maxLength={160} placeholder="Dentist" /></LeadField>
        <div className="grid gap-4 sm:grid-cols-2">
          <LeadField id={`${id}-start`} label="From"><Input id={`${id}-start`} name="startsAt" type="datetime-local" required onChange={follow} /></LeadField>
          <LeadField id={`${id}-end`} label="To"><Input id={`${id}-end`} name="endsAt" type="datetime-local" required /></LeadField>
        </div>
        <FormEnd clash={clash} error={error} pending={pending} save="Block time" anyway="Block time" onCancel={onClose} />
      </form>
    </DialogContent>
  </Dialog>;
}

/** The person's own working week. The calendar shades the rest. */
export function WorkingHoursDialog({ week, organizationId, onClose }: { week: WorkingWeek; organizationId: string; onClose: () => void }) {
  const id = useId(), { run, pending, error, setError, clash, reset } = useCalendarAction(organizationId), [open, setOpen] = useState(week.map(Boolean));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // "To 12:00 AM" means the end of that day.
    const parsed = workingHoursSchema.safeParse({ week: DAYS.map((_, day) => open[day] ? { start: String(form.get(`start-${day}`)), end: String(form.get(`end-${day}`)).replace(/^00:00$/, "24:00") } : null) });
    if (!parsed.success) { setError(parsed.error.issues[0]!.message); return; }
    if (await run("/api/calendar/hours", parsed.data, "Working hours saved.")) onClose();
  }
  return <Dialog open onOpenChange={next => { if (!next && !pending) onClose(); }}>
    <DialogContent showCloseButton={!pending} className="max-h-[90dvh] max-w-[calc(100%-1rem)] gap-4 overflow-y-auto p-5 sm:max-w-lg sm:p-6">
      <DialogHeader className="pr-6"><DialogTitle className="text-lg">Your working hours</DialogTitle><DialogDescription>The calendar shades the time outside them. You can still be booked then.</DialogDescription></DialogHeader>
      <form onSubmit={submit} onChange={reset} aria-busy={pending} className="space-y-4">
        <ul className="divide-y rounded-lg border">{DAYS.map((name, day) => <li key={name} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
          <label className="flex w-28 items-center gap-2.5 text-sm font-medium"><input type="checkbox" className="size-4 accent-primary" checked={open[day]} onChange={event => { const works = event.target.checked; setOpen(current => current.map((value, index) => index === day ? works : value)); }} />{name}</label>
          {open[day] ? <span className="flex items-center gap-2 text-sm text-muted-foreground"><Input id={`${id}-start-${day}`} name={`start-${day}`} type="time" required aria-label={`${name}, from`} defaultValue={week[day]?.start ?? "09:00"} className="w-31" />to<Input name={`end-${day}`} type="time" required aria-label={`${name}, to`} defaultValue={(week[day]?.end ?? "18:00").replace("24:00", "00:00")} className="w-31" /></span> : <span className="text-sm text-muted-foreground">Day off</span>}
        </li>)}</ul>
        <FormEnd clash={clash} error={error} pending={pending} save="Save hours" anyway="Save hours" onCancel={onClose} />
      </form>
    </DialogContent>
  </Dialog>;
}
