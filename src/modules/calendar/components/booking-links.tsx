"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Copy, Link2, MessageCircle, RefreshCw, Reply } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { leadRequest } from "@/modules/leads/client";
import { formatLeadDate, fromDubaiDateTimeInput, LeadField, LeadFormMessage, selectClassName, textareaClassName, toDubaiDateTimeInput } from "@/modules/leads/components/lead-ui";
import type { LeadPropertyData } from "@/modules/leads/server/property-service";
import { copyText } from "@/modules/video-calls/components/client-link";
import { bookingAnswerSchema, bookingLinkSchema } from "../booking";
import { DEFAULT_VIEWING_MINUTES, lengthLabel, VIEWING_LENGTHS } from "../model";
import type { BookingView } from "../types";
import { FormEnd } from "./calendar-form";
import { assigneeChoices } from "./schedule-viewing-form";
import { useCalendarAction } from "./use-calendar-action";

const when = (time: number) => formatLeadDate(new Date(time).toISOString(), true);

/** A prepared message. EstateOS sends nothing here: the agent copies it, opens WhatsApp with it, or saves it as a reply that is approved like any other. */
function ClientMessage({ booking, kind, organizationId }: { booking: BookingView; kind: "INVITE" | "CONFIRMATION"; organizationId: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState(""), text = kind === "INVITE" ? booking.invite : booking.confirmation;
  if (!text) return null;
  async function draft() {
    setBusy(true); setError("");
    try {
      const { conversationId } = await leadRequest<{ conversationId: string }>(`/api/leads/${booking.leadId}/bookings/${booking.id}/draft`, "POST", { message: kind }, organizationId);
      toast.success("Saved as a draft reply. Check it, then send it.");
      router.push(`/inbox/${conversationId}`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The draft could not be saved."); setBusy(false); }
  }
  return <div className="space-y-3">
    <p className="rounded-lg border bg-muted/40 p-3 text-sm leading-6 break-words" data-testid="client-message">{text}</p>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" onClick={() => void copyText(text, "Message copied.")}><Copy aria-hidden="true" />Copy message</Button>
      {kind === "INVITE" && <Button type="button" size="sm" variant="outline" onClick={() => void copyText(booking.link!, "Link copied.")}><Link2 aria-hidden="true" />Copy link</Button>}
      <a className={buttonVariants({ size: "sm", variant: "outline" })} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void draft()}><Reply aria-hidden="true" />Put in a reply</Button>
    </div>
    <LeadFormMessage message={error} />
  </div>;
}

/** Makes the link for one shortlisted property, or shows the one there is. */
export function BookingLinkDialog({ leadId, data, propertyId, reference, booking, disabled }: { leadId: string; data: LeadPropertyData; propertyId: string; reference: string; booking?: BookingView; disabled: boolean }) {
  const id = useId(), [open, setOpen] = useState(false), [renewing, setRenewing] = useState(false), { run, pending, error, setError, reset } = useCalendarAction(data.organizationId);
  const choices = assigneeChoices(data, data.shortlist.find(item => item.propertyId === propertyId)?.property.assignedMembershipId);
  const assignee = [booking?.agentId, data.leadAssignedMembershipId].find(wanted => choices.some(row => row.id === wanted)) ?? choices[0]?.id ?? "";
  // After a viewing took place, its link has nothing left to offer.
  const current = booking?.link && booking.step !== "DONE" ? booking : undefined;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget), parsed = bookingLinkSchema.safeParse({ propertyId, assignedMembershipId: form.get("assignedMembershipId"), durationMinutes: Number(form.get("durationMinutes")) });
    if (!parsed.success) { setError(parsed.error.issues[0]!.message); return; }
    if (await run(`/api/leads/${leadId}/bookings`, parsed.data, "Booking link ready.")) setRenewing(false);
  }
  return <Dialog open={open} onOpenChange={value => { if (!pending) { setOpen(value); setRenewing(false); reset(); } }}>
    <DialogTrigger render={<Button variant="outline" size="sm" disabled={disabled} />}><Link2 aria-hidden="true" />{current ? "Booking link" : "Send booking link"}</DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Booking link</DialogTitle><DialogDescription>{reference}. The client picks one of the agent&apos;s free times, and nothing is booked until you confirm it.</DialogDescription></DialogHeader>
      {current && !renewing ? <div className="space-y-4">
        <ClientMessage booking={current} kind="INVITE" organizationId={data.organizationId} />
        <p className="text-xs leading-5 text-muted-foreground">Shows {current.agent}&apos;s free times for a viewing of {lengthLabel(current.minutes)}. Works until {formatLeadDate(current.expiresAt, true)}. The page never shows the unit number or address.</p>
        <Button type="button" size="sm" variant="ghost" className="-ml-2.5 text-muted-foreground" onClick={() => setRenewing(true)}><RefreshCw aria-hidden="true" />Make a new link</Button>
      </div> : <form onSubmit={submit} onChange={reset} aria-busy={pending} className="space-y-4">
        <LeadField id={`${id}-agent`} label="Agent" hint={choices.length ? "The client sees this person's name and free times." : "No one can take this viewing yet. Assign the lead and the property to the same agent, or ask an administrator."}><select id={`${id}-agent`} name="assignedMembershipId" className={selectClassName} defaultValue={assignee} required>{choices.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></LeadField>
        <LeadField id={`${id}-length`} label="Length"><select id={`${id}-length`} name="durationMinutes" className={selectClassName} defaultValue={booking?.minutes ?? DEFAULT_VIEWING_MINUTES}>{[...new Set<number>([...VIEWING_LENGTHS, booking?.minutes ?? DEFAULT_VIEWING_MINUTES])].sort((a, b) => a - b).map(value => <option key={value} value={value}>{lengthLabel(value)}</option>)}</select></LeadField>
        {current && <p className="text-xs leading-5 text-muted-foreground">The link you have now stops working. A time the client already asked for or booked stays.</p>}
        <FormEnd clash="" anyway="" error={error} pending={pending} save={current ? "Replace the link" : "Create link"} disabled={!choices.length} onCancel={current ? () => setRenewing(false) : undefined} />
      </form>}
    </DialogContent>
  </Dialog>;
}

type Asked = { kind: "offer" | "decline"; booking: BookingView } | { kind: "tell"; booking: BookingView } | null;

/** Booking links with their state, and the answers to those that wait. On the calendar each row also names the client. */
export function BookingRequests({ bookings, organizationId, withClient = false, onSaved }: { bookings: BookingView[]; organizationId: string; withClient?: boolean; onSaved?: () => void }) {
  const router = useRouter(), [asked, setAsked] = useState<Asked>(null), told = () => { setAsked(null); router.refresh(); onSaved?.(); };
  return <>
    {bookings.length > 0 && <ul className="space-y-3">{bookings.map(booking => <BookingRow key={booking.id} booking={booking} organizationId={organizationId} withClient={withClient} onAsk={setAsked} />)}</ul>}
    {asked && asked.kind !== "tell" && <AnswerDialog kind={asked.kind} booking={asked.booking} organizationId={organizationId} onClose={() => setAsked(null)} onSaved={onSaved} />}
    {asked?.kind === "tell" && <Dialog open onOpenChange={open => { if (!open) told(); }}><DialogContent><DialogHeader><DialogTitle>Tell {asked.booking.client}</DialogTitle><DialogDescription>EstateOS doesn&apos;t send this by itself. The client also sees the time on their booking page.</DialogDescription></DialogHeader><ClientMessage booking={asked.booking} kind="CONFIRMATION" organizationId={organizationId} /></DialogContent></Dialog>}
  </>;
}

const STATES: Record<BookingView["step"], string> = { CHOOSE: "Link sent", WAITING: "Waiting for you", OFFERED: "Waiting for the client", DECLINED: "Declined", CANCELLED: "Cancelled", BOOKED: "Booked", DONE: "Viewing over" };

function BookingRow({ booking, organizationId, withClient, onAsk }: { booking: BookingView; organizationId: string; withClient: boolean; onAsk: (asked: Asked) => void }) {
  const { run, pending, error, clash } = useCalendarAction(organizationId), waiting = booking.step === "WAITING";
  const line = waiting ? `Asks for ${when(booking.time!)}` : booking.step === "OFFERED" ? `Offered ${when(booking.time!)}` : booking.step === "CHOOSE" ? booking.link ? "The client hasn't chosen a time yet" : "The link expired before a time was chosen" : booking.step === "BOOKED" ? when(booking.booked!) : null;
  const confirm = () => run(`/api/leads/${booking.leadId}/bookings/${booking.id}`, { action: "confirm", expectedUpdatedAt: booking.updatedAt, acceptClash: Boolean(clash) }, "Viewing booked.", result => onAsk({ kind: "tell", booking: result as BookingView }));
  return <li className="space-y-3 rounded-xl border p-4" data-testid="booking-request">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 space-y-1"><p className="text-sm font-semibold">{withClient ? <Link href={`/leads/${booking.leadId}#lead-viewings`} className="text-primary hover:underline">{booking.client}</Link> : booking.property}</p>{line && <p className="text-sm">{line}</p>}<p className="text-xs text-muted-foreground">{[withClient && booking.property, lengthLabel(booking.minutes), `with ${booking.agent}`].filter(Boolean).join(" · ")}</p></div><Badge variant={waiting ? "default" : "outline"}>{STATES[booking.step]}</Badge></div>
    {booking.booked && booking.step !== "BOOKED" && <p className="text-xs text-muted-foreground">Booked now for {when(booking.booked)}. That stays until another time is confirmed.</p>}
    {booking.clientNote && (waiting || booking.step === "OFFERED") && <blockquote className="border-l-2 pl-3 text-sm whitespace-pre-wrap break-words">{booking.clientNote}</blockquote>}
    {clash && <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm">{clash} Offer another time, or go on if that is fine.</p>}
    <LeadFormMessage message={error} />
    {waiting && <div className="flex flex-wrap gap-2"><Button size="sm" disabled={pending} onClick={() => void confirm()}>{clash ? "Book anyway" : "Confirm"}</Button><Button size="sm" variant="outline" disabled={pending} onClick={() => onAsk({ kind: "offer", booking })}>Offer another time</Button><Button size="sm" variant="ghost" disabled={pending} onClick={() => onAsk({ kind: "decline", booking })}>Decline</Button></div>}
    {booking.step === "OFFERED" && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={pending} onClick={() => onAsk({ kind: "offer", booking })}>Change the offer</Button><Button size="sm" variant="ghost" disabled={pending} onClick={() => onAsk({ kind: "decline", booking })}>Decline</Button></div>}
    {booking.step === "BOOKED" && booking.confirmation && <Button size="sm" variant="outline" onClick={() => onAsk({ kind: "tell", booking })}><MessageCircle aria-hidden="true" />Confirmation message</Button>}
  </li>;
}

function AnswerDialog({ kind, booking, organizationId, onClose, onSaved }: { kind: "offer" | "decline"; booking: BookingView; organizationId: string; onClose: () => void; onSaved?: () => void }) {
  const id = useId(), { run, pending, error, setError, reset } = useCalendarAction(organizationId), offer = kind === "offer";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget), common = { action: kind, expectedUpdatedAt: booking.updatedAt, note: form.get("note") };
    const parsed = bookingAnswerSchema.safeParse(offer ? { ...common, startsAt: fromDubaiDateTimeInput(String(form.get("startsAt") ?? "")) } : common);
    if (!parsed.success) { setError(parsed.error.issues[0]!.message); return; }
    if (await run(`/api/leads/${booking.leadId}/bookings/${booking.id}`, parsed.data, offer ? "Time offered." : "Request declined.")) { onSaved?.(); onClose(); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}><DialogContent showCloseButton={!pending}>
    <DialogHeader><DialogTitle>{offer ? "Offer another time" : "Decline this request?"}</DialogTitle><DialogDescription>{offer ? "If the client accepts, the viewing is booked at once. The time is kept free for them for up to a day." : `${booking.client} can still choose another time with the link.${booking.booked ? " The viewing already booked stays." : ""}`} EstateOS doesn&apos;t message the client; they see it on their booking page.</DialogDescription></DialogHeader>
    <form onSubmit={submit} onChange={reset} aria-busy={pending} className="space-y-4">
      {offer && <LeadField id={`${id}-time`} label="Date and time"><Input id={`${id}-time`} name="startsAt" type="datetime-local" required className="h-10" defaultValue={booking.time ? toDubaiDateTimeInput(new Date(booking.time).toISOString()) : undefined} /></LeadField>}
      <LeadField id={`${id}-note`} label="Message to the client (optional)"><textarea id={`${id}-note`} name="note" maxLength={500} className={textareaClassName} defaultValue={booking.agentNote ?? ""} /></LeadField>
      <FormEnd clash="" anyway="" error={error} pending={pending} save={offer ? "Offer this time" : "Decline"} onCancel={onClose} />
    </form>
  </DialogContent></Dialog>;
}
