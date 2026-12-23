"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Loader2, Maximize2, Pencil, PhoneOff, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { communicationsGet, communicationsSend, errorMessage } from "@/modules/communications/client";
import { fromDubaiDateTimeInput, LeadAvatar, LeadField, LeadFormMessage, selectClassName, textareaClassName, toDubaiDateTimeInput } from "@/modules/leads/components/lead-ui";
import { formatDubaiTime, formatLeadDate } from "@/modules/leads/format-date";
import { DURATIONS } from "../model";
import type { VideoCallView } from "../server/service";
import { VideoStatus } from "./call-list";
import { useVideoCall } from "./call-provider";
import { ClientLink } from "./client-link";
import { DeviceSetup } from "./device-setup";
import { VideoNotConfigured } from "./video-home";

const REFRESH_MS = 10_000;

function Panel({title, children}: {title: string; children: ReactNode}) {
  return <section className="space-y-3 rounded-xl border bg-card p-4 shadow-xs sm:p-5"><h2 className="text-sm font-semibold">{title}</h2>{children}</section>;
}

function EditCall({call, organizationId, onDone}: {call: VideoCallView; organizationId: string; onDone: () => void}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({title: call.title, startsAt: "", duration: call.durationMinutes, agenda: "", waitingRoom: call.waitingRoom});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function change(next: boolean) {
    if (next) { setForm({title: call.title, startsAt: toDubaiDateTimeInput(call.startsAt), duration: call.durationMinutes, agenda: call.agenda ?? "", waitingRoom: call.waitingRoom}); setError(""); }
    setOpen(next);
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await communicationsSend(`/api/video/calls/${call.id}`, organizationId, "PUT", {expectedRevision: call.revision, title: form.title, startsAt: fromDubaiDateTimeInput(form.startsAt), durationMinutes: form.duration, agenda: form.agenda, waitingRoom: form.waitingRoom}, "The call could not be changed.");
      setOpen(false); toast.success("Video call updated."); onDone();
    } catch (problem) { setError(errorMessage(problem, "The call could not be changed.")); } finally { setBusy(false); }
  }
  const lengths = [...new Set([...DURATIONS, call.durationMinutes])].sort((a, b) => a - b);
  return <Dialog open={open} onOpenChange={change}><DialogTrigger render={<Button variant="outline" size="lg" />}><Pencil aria-hidden="true" />Edit</DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-2rem)] scroll-pb-20 overflow-y-auto overscroll-contain p-4 sm:max-w-lg sm:p-5"><DialogHeader><DialogTitle>Edit video call</DialogTitle><DialogDescription>The client link stays the same. Let people know if the time changes.</DialogDescription></DialogHeader>
      <form onSubmit={event => void submit(event)} className="space-y-4">
        <LeadField id={`${id}-title`} label="Title"><Input id={`${id}-title`} required maxLength={160} value={form.title} onChange={event => setForm({...form, title: event.target.value})} className="h-10" /></LeadField>
        <div className="grid gap-3 sm:grid-cols-2"><LeadField id={`${id}-start`} label="Date and time (Dubai)"><Input id={`${id}-start`} type="datetime-local" required value={form.startsAt} onChange={event => setForm({...form, startsAt: event.target.value})} className="h-10 appearance-none" /></LeadField>
          <LeadField id={`${id}-length`} label="Length"><select id={`${id}-length`} className={selectClassName} value={form.duration} onChange={event => setForm({...form, duration: Number(event.target.value)})}>{lengths.map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</select></LeadField></div>
        <LeadField id={`${id}-agenda`} label="Agenda (optional)"><textarea id={`${id}-agenda`} className={textareaClassName} maxLength={2000} value={form.agenda} onChange={event => setForm({...form, agenda: event.target.value})} /></LeadField>
        {call.kind === "CLIENT" && <label className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5 text-sm"><span>Guests wait until you let them in</span><Switch aria-label="Guests wait until you let them in" checked={form.waitingRoom} onCheckedChange={waitingRoom => setForm({...form, waitingRoom})} /></label>}
        <LeadFormMessage message={error} />
        <div className="sticky -bottom-4 -mx-4 -mb-4 flex gap-2 border-t bg-popover px-4 py-3 *:flex-1 sm:-bottom-5 sm:-mx-5 sm:-mb-5 sm:justify-end sm:px-5 sm:*:flex-none"><Button type="button" size="lg" variant="ghost" onClick={() => setOpen(false)}>Close</Button><Button type="submit" size="lg" disabled={busy}>{busy && <Loader2 className="animate-spin" aria-hidden="true" />}Save changes</Button></div>
      </form></DialogContent></Dialog>;
}

function ConfirmAction({label, title, description, action, busy, onConfirm}: {label: ReactNode; title: string; description: string; action: string; busy: boolean; onConfirm: () => Promise<boolean>}) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger render={<Button variant="outline" size="lg" className="text-destructive" />}>{label}</DialogTrigger>
    <DialogContent className="p-5"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <div className="flex justify-end gap-2"><Button size="lg" variant="ghost" onClick={() => setOpen(false)}>Keep it</Button><Button size="lg" variant="destructive" disabled={busy} onClick={() => void onConfirm().then(done => { if (done) setOpen(false); })}>{action}</Button></div></DialogContent></Dialog>;
}

function Notes({call, organizationId, onDone}: {call: VideoCallView; organizationId: string; onDone: () => void}) {
  const [notes, setNotes] = useState(call.notes ?? "");
  const [busy, setBusy] = useState(false);
  if (!call.canManage) return <p className="text-sm leading-6 wrap-anywhere whitespace-pre-wrap" dir="auto">{call.notes ?? <span className="text-muted-foreground">The host has not added notes.</span>}</p>;
  async function save() {
    setBusy(true);
    try { await communicationsSend(`/api/video/calls/${call.id}/notes`, organizationId, "POST", {notes}, "The notes could not be saved."); toast.success("Notes saved."); onDone(); }
    catch (error) { toast.error(errorMessage(error, "The notes could not be saved.")); } finally { setBusy(false); }
  }
  return <div className="space-y-2"><textarea aria-label="Call notes" dir="auto" className={textareaClassName} maxLength={8000} value={notes} onChange={event => setNotes(event.target.value)} placeholder="What was agreed, and what happens next" />
    <Button size="sm" disabled={busy || notes.trim() === (call.notes ?? "")} onClick={() => void save()}>{busy && <Loader2 className="animate-spin" aria-hidden="true" />}Save notes</Button></div>;
}

function Attendance({call}: {call: VideoCallView}) {
  const times = (row: {joinedAt: string | null; leftAt: string | null}) => row.joinedAt ? `Joined ${formatDubaiTime(row.joinedAt)}${row.leftAt ? `, left ${formatDubaiTime(row.leftAt)}` : ""}` : null;
  const over = call.status === "ENDED" || call.status === "CANCELLED";
  const rows = [{key: "host", name: call.host.name, tag: "Host", detail: null as string | null},
    ...call.invitees.map(row => ({key: row.membershipId, name: row.name, tag: "", detail: times(row) ?? (row.status === "DECLINED" ? "Declined" : over ? "Did not join" : row.ringing ? "Ringing…" : "Invited")})),
    ...call.guests.map(row => ({key: row.id, name: row.name, tag: "Guest", detail: times(row)}))];
  return <ul className="space-y-2.5">{rows.map(row => <li key={row.key} className="flex items-center gap-2.5"><LeadAvatar name={row.name} /><div className="min-w-0 flex-1"><p className="truncate text-sm">{row.name}{row.tag && <span className="ml-2 text-xs text-muted-foreground">{row.tag}</span>}</p>{row.detail && <p className="text-xs text-muted-foreground tabular-nums">{row.detail}</p>}</div></li>)}</ul>;
}

export function VideoCallPage({callId, organizationId, canConfigure}: {callId: string; organizationId: string; canConfigure: boolean}) {
  const {activeId, joining, finished, join, restore} = useVideoCall();
  const [call, setCall] = useState<VideoCallView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const path = `/api/video/calls/${callId}`;
  const load = useCallback(() => communicationsGet<VideoCallView>(path, "The video call could not be loaded.")
    .then(result => { setCall(result); setError(null); }, problem => setError(errorMessage(problem, "The video call could not be loaded."))), [path]);
  const open = !call || call.status === "SCHEDULED" || call.status === "LIVE";
  useEffect(() => {
    void load();
    if (!open) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") void load(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, finished, open]);

  async function act(action: "end" | "cancel", done: string, fallback: string) {
    setBusy(true);
    try { await communicationsSend(`${path}/${action}`, organizationId, "POST", {}, fallback); toast.success(done); await load(); return true; }
    catch (problem) { toast.error(errorMessage(problem, fallback)); return false; } finally { setBusy(false); }
  }
  const back = <Link href="/video" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" aria-hidden="true" />Video calls</Link>;
  if (!call) return <div className="space-y-5">{back}{error ? <div role="alert" className="space-y-3 rounded-xl border bg-card p-6"><p className="text-sm">{error}</p><Button variant="outline" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div>
    : <div role="status" aria-label="Loading the video call" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]"><Skeleton className="h-96 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>}</div>;

  const live = call.status === "LIVE", scheduled = call.status === "SCHEDULED", inCall = activeId === call.id;
  return <div className="space-y-5">{back}
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2.5"><h1 className="min-w-0 text-xl font-semibold wrap-anywhere tracking-tight sm:text-2xl">{call.title}</h1><span data-testid="video-status"><VideoStatus status={call.status} /></span></div>
      <p className="text-sm wrap-anywhere text-muted-foreground">{formatLeadDate(call.startedAt ?? call.startsAt, true)} · {call.status === "ENDED" ? `${call.minutes} min` : live && !call.scheduled ? "started now" : `${call.durationMinutes} min planned`} · {call.kind === "TEAM" ? "Team call" : <>Client call{call.client && <> with <Link href={call.client.href} className="font-medium text-primary hover:underline">{call.client.name}</Link></>}</>}</p></div>
      {call.canManage && (scheduled || live) && <div className="flex shrink-0 flex-wrap gap-2 *:flex-1 sm:*:flex-none">
        {scheduled && <><EditCall call={call} organizationId={organizationId} onDone={() => void load()} /><ConfirmAction label="Cancel call" title="Cancel this video call?" description="The client link stops working. EstateOS does not message the client, so let them know." action="Cancel call" busy={busy} onConfirm={() => act("cancel", "Video call cancelled.", "The call could not be cancelled.")} /></>}
        {live && !inCall && <ConfirmAction label={<><PhoneOff aria-hidden="true" />End for everyone</>} title="End the call for everyone?" description="Everyone is disconnected, and the client link stops working." action="End call" busy={busy} onConfirm={() => act("end", "The call has ended.", "The call could not be ended.")} />}
      </div>}</div>
    {!call.configured && open && <VideoNotConfigured canConfigure={canConfigure} />}
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        {inCall ? <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5 shadow-xs"><p className="text-sm font-medium">You are in this call.</p><Button size="lg" onClick={restore}><Maximize2 aria-hidden="true" />Return to the call</Button></section>
          : open && call.configured && <section className="rounded-xl border bg-card p-4 shadow-xs sm:p-5"><DeviceSetup joinLabel={live ? "Join now" : "Start the call"} busy={joining === call.id} onJoin={media => void join(call.id, organizationId, media)}>
            {activeId && <p className="text-sm text-muted-foreground">You will leave the call you are in now.</p>}</DeviceSetup></section>}
        {call.agenda && <Panel title="Agenda"><p className="text-sm leading-6 wrap-anywhere whitespace-pre-wrap" dir="auto">{call.agenda}</p></Panel>}
        {(live || call.status === "ENDED") && <Panel title="Notes"><Notes key={`${call.id}:${call.canManage}`} call={call} organizationId={organizationId} onDone={() => void load()} /></Panel>}
        {call.status === "CANCELLED" && <Panel title="This call was cancelled"><Link href="/video" className={buttonVariants({variant: "outline"})}>See other calls</Link></Panel>}
      </div>
      <div className="min-w-0 space-y-5">
        {open && call.configured && (call.kind === "CLIENT" || call.canManage) && <Panel title="Client link"><ClientLink call={call} organizationId={organizationId} onChange={setCall} /></Panel>}
        <Panel title="People"><Attendance call={call} /></Panel>
      </div>
    </div>
  </div>;
}
