"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Building2, CalendarCheck, Clock, LoaderCircle, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { spokenTime } from "../booking";
import { dayKey, lengthLabel } from "../model";
import type { PublicBooking } from "../types";
import { at } from "./calendar-ui";

const chip = { weekday: new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "short" }), day: new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short" }) };

/** The client's page. It has no account behind it: every step sends the signed link again, and the server decides. */
export function ClientBooking({ bookingKey, booking }: { bookingKey: string; booking: PublicBooking }) {
  const router = useRouter(), [refreshing, refresh] = useTransition(), [sending, setSending] = useState(false), [error, setError] = useState(""), [choosing, setChoosing] = useState(false), [cancelling, setCancelling] = useState(false);
  const busy = sending || refreshing, { step, time, booked, agent } = booking, fresh = step === "CHOOSE" || step === "CANCELLED" || step === "DECLINED";
  async function send(body: Record<string, unknown>) {
    if (busy) return;
    setSending(true); setError("");
    try {
      const response = await fetch(`/api/public/viewings/${encodeURIComponent(bookingKey)}`, { method: "POST", credentials: "omit", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result: { error?: { message?: string } } = await response.json().catch(() => ({}));
      if (response.ok) { setChoosing(false); setCancelling(false); } else setError(result.error?.message || "This couldn't be saved. Please try again.");
      // After a refusal the page shows the times that are left.
      refresh(() => router.refresh());
    } catch { setError("There is no connection. Please check it and try again."); }
    finally { setSending(false); }
  }
  return <main className="min-h-dvh bg-muted/40 px-4 py-8 sm:py-12"><div className="mx-auto w-full max-w-xl space-y-4">
    <p className="text-center text-sm font-medium text-muted-foreground">{booking.company}</p>
    <section className="space-y-5 rounded-2xl border bg-card p-5 shadow-xs sm:p-7" aria-busy={busy}>
      <header className="space-y-3 border-b pb-5">
        <h1 className="text-xl font-semibold tracking-tight">{booking.title}</h1>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          {booking.place && <li className="flex items-center gap-2"><Building2 className="size-4 shrink-0" aria-hidden="true" />{booking.place}</li>}
          <li className="flex items-center gap-2"><UserRound className="size-4 shrink-0" aria-hidden="true" />With {agent}</li>
          <li className="flex items-center gap-2"><Clock className="size-4 shrink-0" aria-hidden="true" />{lengthLabel(booking.minutes)}. Times are in Dubai.</li>
        </ul>
      </header>

      {step === "WAITING" && time && <Status title="Waiting for confirmation">You asked for <b>{spokenTime(time)}</b>. {agent} will confirm it or offer another time. Come back to this page to see the answer.</Status>}
      {step === "OFFERED" && time && <Status title={`${agent} offers another time`}><b>{spokenTime(time)}</b></Status>}
      {step === "DECLINED" && <Status title={booked ? "The new time isn't possible" : "This time isn't possible"}>{booking.times.length ? "You can choose another time below." : `Please contact ${agent}.`}</Status>}
      {step === "CANCELLED" && <Status title="This viewing is cancelled">{booking.times.length ? "You can choose a new time below." : `Please contact ${agent} for a new time.`}</Status>}
      {step === "DONE" && <Status title="This viewing is over">If you would like to see the property again, please contact {agent}.</Status>}
      {booking.note && <blockquote className="border-l-2 pl-3 text-sm whitespace-pre-wrap break-words">{booking.note}</blockquote>}
      {booked && <div className="flex gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4"><CalendarCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" /><div className="text-sm leading-6"><p className="font-semibold">{step === "BOOKED" ? "Your viewing is confirmed" : "You still have a confirmed viewing"}</p><p>{spokenTime(booked.start)}</p><p className="text-muted-foreground">{step === "BOOKED" ? `${agent} will tell you where to meet.` : "It stays booked until a new time is confirmed."}</p></div></div>}
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      {step !== "DONE" && !fresh && !choosing && <div className="flex flex-wrap gap-2">
        {step === "OFFERED" && time && <Button className="h-10" disabled={busy} onClick={() => void send({ action: "accept", startsAt: new Date(time).toISOString() })}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Accept this time</Button>}
        <Button className="h-10" variant="outline" disabled={busy} onClick={() => { setChoosing(true); setCancelling(false); setError(""); }}>{step === "BOOKED" ? "Ask for another time" : "Choose another time"}</Button>
        {(step === "WAITING" || step === "OFFERED") && <Button className="h-10" variant="ghost" disabled={busy} onClick={() => void send({ action: "withdraw" })}>{booked ? "Keep my confirmed time" : "Take back my request"}</Button>}
      </div>}
      {(fresh || choosing) && <TimePicker booking={booking} busy={busy} onSend={send} onCancel={choosing && !fresh ? () => setChoosing(false) : undefined} />}
      {booked && (cancelling ? <div className="space-y-3 border-t pt-4"><p className="text-sm">Cancel your viewing on {spokenTime(booked.start)}?</p><div className="flex flex-wrap gap-2"><Button className="h-10" variant="destructive" disabled={busy} onClick={() => void send({ action: "cancel" })}>Cancel the viewing</Button><Button className="h-10" variant="ghost" disabled={busy} onClick={() => setCancelling(false)}>Keep it</Button></div></div>
        : <Button variant="ghost" className="-ml-2.5 text-muted-foreground" disabled={busy} onClick={() => setCancelling(true)}>Cancel my viewing</Button>)}
    </section>
  </div></main>;
}

const Status = ({ title, children }: { title: string; children: React.ReactNode }) => <div role="status" className="space-y-1"><h2 className="font-semibold">{title}</h2><p className="text-sm leading-6 text-muted-foreground [&_b]:font-medium [&_b]:text-foreground">{children}</p></div>;

function TimePicker({ booking, busy, onSend, onCancel }: { booking: PublicBooking; busy: boolean; onSend: (body: Record<string, unknown>) => Promise<void>; onCancel?: () => void }) {
  const id = useId(), days = [...new Set(booking.times.map(dayKey))], [picked, setDay] = useState(""), [time, setTime] = useState<number | null>(null), [note, setNote] = useState(""), [reminders, setReminders] = useState(false);
  const day = days.includes(picked) ? picked : days[0], chosen = time !== null && booking.times.includes(time) ? time : null;
  if (!day) return <div className="space-y-3"><p className="text-sm leading-6 text-muted-foreground">There are no free times to choose from at the moment. Please contact {booking.agent}.</p>{onCancel && <Button variant="outline" onClick={onCancel}>Back</Button>}</div>;
  return <form className="space-y-5" onSubmit={event => { event.preventDefault(); if (chosen !== null) void onSend({ action: "request", startsAt: new Date(chosen).toISOString(), note, reminders: Boolean(booking.reminderText) && reminders }); }}>
    <fieldset disabled={busy} className="space-y-3"><legend className="mb-2 text-sm font-medium">Choose a day</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">{days.map(key => { const first = booking.times.find(value => dayKey(value) === key)!; return <button key={key} type="button" aria-pressed={key === day} onClick={() => { setDay(key); setTime(null); }} className={cn("rounded-lg border px-1 py-2 text-center text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", key === day ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted")}><span className="block text-xs text-muted-foreground">{chip.weekday.format(first)}</span>{chip.day.format(first)}</button>; })}</div>
    </fieldset>
    <fieldset disabled={busy}><legend className="mb-2 text-sm font-medium">Choose a time</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{booking.times.filter(value => dayKey(value) === day).map(value => <button key={value} type="button" aria-pressed={value === chosen} onClick={() => setTime(value)} className={cn("h-10 rounded-lg border text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring", value === chosen ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>{at(value)}</button>)}</div>
    </fieldset>
    <div className="space-y-2"><label htmlFor={`${id}-note`} className="text-sm font-medium">Message for {booking.agent} <span className="font-normal text-muted-foreground">(optional)</span></label><textarea id={`${id}-note`} value={note} onChange={event => setNote(event.target.value)} maxLength={500} disabled={busy} className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" /></div>
    {booking.reminderText && <label className="flex items-start gap-3 rounded-lg border p-3 text-sm leading-5"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={reminders} disabled={busy} onChange={event => setReminders(event.target.checked)} /><span>{booking.reminderText} <span className="text-muted-foreground">(optional)</span></span></label>}
    <div className="flex flex-wrap items-center gap-2"><Button type="submit" className="h-10" disabled={busy || chosen === null}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Ask for this time</Button>{onCancel && <Button type="button" className="h-10" variant="ghost" disabled={busy} onClick={onCancel}>Back</Button>}</div>
    <p className="text-xs leading-5 text-muted-foreground" aria-live="polite">{chosen === null ? `${booking.agent} confirms the time before it is booked.` : `You are asking for ${spokenTime(chosen)}. ${booking.agent} confirms it before it is booked.`}</p>
  </form>;
}
