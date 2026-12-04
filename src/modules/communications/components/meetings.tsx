"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, ExternalLink, Loader2, MapPin, Phone, Plus, RefreshCw, Sparkles, Video } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { aiContentHref } from "@/modules/ai/content/components/ai-content-link";
import { formatLeadDate, fromDubaiDateTimeInput, LeadField, LeadFormMessage, selectClassName, textareaClassName, toDubaiDateTimeInput } from "@/modules/leads/components/lead-ui";
import { communicationsGet, communicationsSend, errorMessage } from "../client";
import { SUGGESTION_LABELS, type SuggestionKind } from "../intelligence";
import { MEETING_PROVIDERS, MEETING_PROVIDER_LABELS, MEETING_STATUS_LABELS, needsLink, type MeetingProvider, type MeetingStatus } from "../meetings";
import type { MeetingListView, MeetingView } from "../server/meetings";
import { AcceptFollowUp, SUMMARY_CONFIDENCE, SummarySections } from "./call-summary-panel";
import { Segmented } from "./hub-ui";

type Option = {id: string; name: string};
const FOLLOW_UP_KINDS = ["FOLLOW_UP", "CLARIFY_BUDGET", "SHARE_PAYMENT_PLAN", "ALTERNATIVE_PROPERTY"];
const DURATIONS = [15, 30, 45, 60, 90, 120];
const statusVariant = (status: string) => status === "COMPLETED" ? "secondary" as const : status === "SCHEDULED" ? "outline" as const : "destructive" as const;

/** The meeting's fields; values are read from the form when it is submitted. */
function MeetingFields({prefix, meeting, attendees, selected, startDefault}: {prefix: string; meeting?: MeetingView; attendees: Option[]; selected: string[]; startDefault: string}) {
  const [provider, setProvider] = useState<MeetingProvider>((meeting?.provider as MeetingProvider) ?? "GOOGLE_MEET");
  const duration = meeting ? Math.round((Date.parse(meeting.endsAt) - Date.parse(meeting.startsAt)) / 60_000) : 30;
  return <>
    <LeadField id={`${prefix}-title`} label="Title"><Input id={`${prefix}-title`} name="title" required maxLength={160} defaultValue={meeting?.title ?? "Property consultation"} /></LeadField>
    <div className="grid gap-4 sm:grid-cols-2">
      <LeadField id={`${prefix}-provider`} label="Meeting type"><select id={`${prefix}-provider`} name="provider" className={selectClassName} value={provider} onChange={event => setProvider(event.target.value as MeetingProvider)}>
        {MEETING_PROVIDERS.map(value => <option key={value} value={value}>{MEETING_PROVIDER_LABELS[value]}</option>)}</select></LeadField>
      {needsLink(provider) ? <LeadField id={`${prefix}-url`} label="Meeting link (https)"><Input id={`${prefix}-url`} name="meetingUrl" type="url" required maxLength={490} placeholder="https://" defaultValue={meeting?.meetingUrl ?? ""} /></LeadField>
        : <LeadField id={`${prefix}-location`} label={provider === "PHONE" ? "Phone details (optional)" : "Location (optional)"}><Input id={`${prefix}-location`} name="location" maxLength={200} defaultValue={meeting?.location ?? ""} /></LeadField>}
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <LeadField id={`${prefix}-start`} label="Starts (Dubai time)"><Input id={`${prefix}-start`} name="startsAt" type="datetime-local" required defaultValue={meeting ? toDubaiDateTimeInput(meeting.startsAt) : startDefault} key={startDefault} /></LeadField>
      <LeadField id={`${prefix}-duration`} label="Duration"><select id={`${prefix}-duration`} name="duration" className={selectClassName} defaultValue={String(DURATIONS.includes(duration) ? duration : 30)}>
        {DURATIONS.map(value => <option key={value} value={value}>{value < 60 ? `${value} minutes` : `${value / 60} hour${value > 60 ? "s" : ""}`}</option>)}</select></LeadField>
    </div>
    <LeadField id={`${prefix}-agenda`} label="Agenda (optional)"><textarea id={`${prefix}-agenda`} name="agenda" className={textareaClassName} maxLength={2000} defaultValue={meeting?.agenda ?? ""} /></LeadField>
    {attendees.length > 0 && <fieldset className="space-y-1.5"><legend className="text-sm font-medium">Colleagues to invite</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">{attendees.map(option => <label key={option.id} className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="attendeeIds" value={option.id} defaultChecked={selected.includes(option.id)} className="size-4 accent-primary" />{option.name}</label>)}</div>
    </fieldset>}
    <p className="text-xs text-muted-foreground">EstateOS stores the meeting and its link; the video call opens in the provider&apos;s own app.</p>
  </>;
}

function detailsFrom(form: FormData) {
  const start = fromDubaiDateTimeInput(String(form.get("startsAt") ?? ""));
  const minutes = Number(form.get("duration") ?? 30);
  const provider = String(form.get("provider")) as MeetingProvider;
  return {
    title: String(form.get("title") ?? "").trim(), provider, meetingUrl: needsLink(provider) ? String(form.get("meetingUrl") ?? "").trim() || null : null,
    location: needsLink(provider) ? null : String(form.get("location") ?? "").trim() || null,
    startsAt: start, endsAt: start ? new Date(Date.parse(start) + minutes * 60_000).toISOString() : start, agenda: String(form.get("agenda") ?? "").trim() || null,
  };
}

function ScheduleMeeting({subject, organizationId, onDone}: {subject: {kind: "LEAD" | "CONTACT"; id: string}; organizationId: string; onDone: () => void}) {
  const prefix = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [attendees, setAttendees] = useState<Option[]>([]);
  const [startDefault, setStartDefault] = useState("");
  const [requestId, setRequestId] = useState("");
  function openChange(value: boolean) {
    if (pending) return;
    setOpen(value); setError("");
    if (!value) return;
    setRequestId(crypto.randomUUID());
    // Tomorrow at the next hour, set when the dialog opens (not during render).
    const next = new Date(Date.now() + 86_400_000); next.setUTCMinutes(0, 0, 0);
    setStartDefault(toDubaiDateTimeInput(next.toISOString()));
    communicationsGet<Option[]>("/api/communications/meetings/attendees").then(setAttendees, () => setAttendees([]));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      await communicationsSend("/api/communications/meetings", organizationId, "POST", {
        requestId, ...(subject.kind === "LEAD" ? {leadId: subject.id} : {contactId: subject.id}), attendeeIds: form.getAll("attendeeIds").map(String), details: detailsFrom(form),
      }, "The meeting could not be scheduled.");
      setOpen(false); toast.success("Meeting scheduled."); onDone();
    } catch (problem) { setError(errorMessage(problem, "The meeting could not be scheduled.")); }
    finally { setPending(false); }
  }
  return <Dialog open={open} onOpenChange={openChange}>
    <DialogTrigger render={<Button size="sm" variant="outline" />}><Plus aria-hidden />Schedule meeting</DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Schedule a meeting</DialogTitle><DialogDescription>Nothing is sent to the customer; share the link with them yourself.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4"><fieldset disabled={pending} className="space-y-4">
        <MeetingFields prefix={prefix} attendees={attendees} selected={[]} startDefault={startDefault} />
        <Button type="submit">{pending ? "Scheduling…" : "Schedule"}</Button>
      </fieldset><LeadFormMessage message={error} /></form>
    </DialogContent>
  </Dialog>;
}

const meetingDay = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", day: "numeric"});
const meetingMonth = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", month: "short"});
const meetingTime = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", weekday: "short", hour: "2-digit", minute: "2-digit"});
const STATUS_TONE: Record<MeetingStatus, string> = {
  SCHEDULED: "bg-(--tile-blue) text-(--tile-blue-fg)", COMPLETED: "bg-(--tile-green) text-(--tile-green-fg)",
  CANCELLED: "bg-muted text-muted-foreground", NO_SHOW: "bg-(--tile-rose) text-(--tile-rose-fg)",
};

/** Video, phone or in person, as an icon beside the provider's name. */
function ProviderIcon({provider}: {provider: MeetingProvider}) {
  return provider === "IN_PERSON" ? <MapPin className="size-3.5" aria-hidden /> : provider === "PHONE" ? <Phone className="size-3.5" aria-hidden /> : <Video className="size-3.5" aria-hidden />;
}

function MeetingRow({meeting}: {meeting: MeetingListView["meetings"][number]}) {
  const who = meeting.lead?.fullName ?? meeting.contact?.fullName ?? "Customer";
  const start = new Date(meeting.startsAt);
  const status = meeting.status as MeetingStatus;
  const provider = meeting.provider as MeetingProvider;
  return <li><Link href={`/communications/meetings/${meeting.id}`} className="group flex items-center gap-3 px-3 py-3 text-sm transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/60">
    <span className={cn("flex w-12 shrink-0 flex-col items-center rounded-lg border py-1.5 leading-none", status === "SCHEDULED" ? "bg-card" : "bg-muted/40 text-muted-foreground")} aria-hidden>
      <span className="text-[10px] font-medium uppercase">{meetingMonth.format(start)}</span>
      <span className="mt-0.5 text-lg font-semibold tabular-nums">{meetingDay.format(start)}</span>
    </span>
    <div className="min-w-0 flex-1">
      <p className="truncate font-medium group-hover:underline">{meeting.title}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
        <span className="font-medium text-foreground/80">{who}</span>
        <span className="tabular-nums">{meetingTime.format(start)}</span>
        <span className="inline-flex items-center gap-1"><ProviderIcon provider={provider} />{MEETING_PROVIDER_LABELS[provider]}</span>
        <span className="hidden sm:inline">{meeting.organizerMembership.userProfile?.displayName ?? "Organizer"}</span>
      </p>
    </div>
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS_TONE[status])}>{MEETING_STATUS_LABELS[status]}</span>
    <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground/60 sm:block" aria-hidden />
  </Link></li>;
}

/** Meetings on a lead or contact page, with scheduling. */
export function MeetingPanel({subject, organizationId}: {subject: {kind: "LEAD" | "CONTACT"; id: string}; organizationId: string}) {
  const [view, setView] = useState<MeetingListView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = subject.kind === "LEAD" ? `leadId=${subject.id}` : `contactId=${subject.id}`;
  const load = useCallback(() => communicationsGet<MeetingListView>(`/api/communications/meetings?when=ALL&${query}`, "Meetings could not be loaded.")
    .then(result => { setView(result); setError(null); }, problem => setError(errorMessage(problem, "Meetings could not be loaded."))), [query]);
  useEffect(() => { void load(); }, [load]);
  return <Card id="meetings" className="gap-4 py-5 shadow-xs ring-border"><CardHeader className="px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="space-y-1">
    <CardTitle role="heading" aria-level={2}>Meetings</CardTitle><CardDescription>Video, phone and in-person meetings. Links open in the provider&apos;s app.</CardDescription></div>
    <ScheduleMeeting subject={subject} organizationId={organizationId} onDone={() => void load()} /></div></CardHeader>
    <CardContent className="px-5">
      {error ? <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw aria-hidden />Try again</Button></div>
        : !view ? <p role="status" className="text-sm text-muted-foreground">Loading meetings…</p>
        : view.meetings.length ? <ul className="divide-y rounded-md border" aria-label="Meetings">{view.meetings.map(meeting => <MeetingRow key={meeting.id} meeting={meeting} />)}</ul>
        : <p className="text-sm text-muted-foreground">No meetings yet.</p>}
    </CardContent></Card>;
}

/** The hub's meeting list. */
export function MeetingList() {
  const [when, setWhen] = useState<"UPCOMING" | "PAST" | "ALL">("UPCOMING");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<MeetingListView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => communicationsGet<MeetingListView>(`/api/communications/meetings?when=${when}&page=${page}`, "Meetings could not be loaded.")
    .then(result => { setView(result); setError(null); }, problem => setError(errorMessage(problem, "Meetings could not be loaded."))), [when, page]);
  useEffect(() => { void load(); }, [load]);
  return <div className="overflow-hidden rounded-lg border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5">
      <Segmented label="Which meetings" value={when} onChange={value => { setWhen(value); setPage(1); }}
        options={[{value: "UPCOMING", label: "Upcoming"}, {value: "PAST", label: "Past"}, {value: "ALL", label: "All"}]} />
      <p className="text-xs text-muted-foreground">Schedule meetings from a lead or contact page. Times are in Dubai.</p>
    </div>
    {error ? <div className="space-y-2 p-6"><p role="alert" className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw aria-hidden />Try again</Button></div>
      : !view ? <div role="status" aria-label="Loading meetings" className="space-y-2 p-3">{Array.from({length: 3}, (_, index) => <div key={index} className="h-14 animate-pulse rounded-lg bg-muted/50" />)}</div>
      : view.meetings.length ? <ul className="divide-y" aria-label="Meetings">{view.meetings.map(meeting => <MeetingRow key={meeting.id} meeting={meeting} />)}</ul>
      : <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
        <CalendarClock className="size-5 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">{when === "UPCOMING" ? "No upcoming meetings" : when === "PAST" ? "No past meetings" : "No meetings yet"}</p>
        <p className="max-w-sm text-xs text-muted-foreground">Open a lead or contact and choose Schedule meeting to plan a video call, phone call or visit.</p>
        <Link href="/leads" className={cn(buttonVariants({variant: "outline", size: "sm"}), "mt-1")}>Open leads</Link>
      </div>}
    {view && (page > 1 || view.hasMore) && <nav aria-label="Meeting pages" className="flex items-center justify-end gap-1 border-t px-3 py-2">
      <Button size="sm" variant="outline" className="h-7 text-xs" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft aria-hidden />Previous</Button>
      <span className="px-2 text-xs text-muted-foreground tabular-nums">Page {page}</span>
      <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!view.hasMore} onClick={() => setPage(page + 1)}>Next<ChevronRight aria-hidden /></Button>
    </nav>}
  </div>;
}

function EditMeeting({meeting, organizationId, onDone}: {meeting: MeetingView; organizationId: string; onDone: () => void}) {
  const prefix = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      await communicationsSend(`/api/communications/meetings/${meeting.id}`, organizationId, "PUT", {expectedRevision: meeting.revision, details: detailsFrom(form), notes: meeting.notes, attendeeIds: form.getAll("attendeeIds").map(String)}, "The meeting could not be saved.");
      setOpen(false); toast.success("Meeting updated."); onDone();
    } catch (problem) { setError(errorMessage(problem, "The meeting could not be saved.")); }
    finally { setPending(false); }
  }
  return <Dialog open={open} onOpenChange={value => { if (!pending) { setOpen(value); setError(""); } }}>
    <DialogTrigger render={<Button size="sm" variant="outline" />}>Edit</DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Edit the meeting</DialogTitle><DialogDescription>Changes are not sent to anyone.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4"><fieldset disabled={pending} className="space-y-4">
        <MeetingFields prefix={prefix} meeting={meeting} attendees={meeting.attendeeOptions.filter(option => option.id !== meeting.organizerMembershipId).map(option => ({id: option.id, name: option.name}))}
          selected={meeting.attendees.map(row => row.membershipId)} startDefault="" />
        <Button type="submit">{pending ? "Saving…" : "Save"}</Button>
      </fieldset><LeadFormMessage message={error} /></form>
    </DialogContent>
  </Dialog>;
}

function CompleteMeeting({meeting, organizationId, onDone}: {meeting: MeetingView; organizationId: string; onDone: () => void}) {
  const prefix = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    const notes = String(new FormData(event.currentTarget).get("notes") ?? "").trim();
    try {
      await communicationsSend(`/api/communications/meetings/${meeting.id}/status`, organizationId, "POST", {expectedRevision: meeting.revision, status: "COMPLETED", notes: notes || null}, "The meeting could not be updated.");
      setOpen(false); toast.success("Meeting marked as held."); onDone();
    } catch (problem) { setError(errorMessage(problem, "The meeting could not be updated.")); }
    finally { setPending(false); }
  }
  return <Dialog open={open} onOpenChange={value => { if (!pending) { setOpen(value); setError(""); } }}>
    <DialogTrigger render={<Button size="sm" />}>Mark as held</DialogTrigger>
    <DialogContent><DialogHeader><DialogTitle>Meeting held</DialogTitle><DialogDescription>Record what was discussed. Notes stay internal.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4"><fieldset disabled={pending} className="space-y-4">
        <LeadField id={`${prefix}-notes`} label="Notes"><textarea id={`${prefix}-notes`} name="notes" rows={6} className={textareaClassName} maxLength={8000} defaultValue={meeting.notes ?? ""} /></LeadField>
        <Button type="submit">{pending ? "Saving…" : "Save"}</Button>
      </fieldset><LeadFormMessage message={error} /></form>
    </DialogContent>
  </Dialog>;
}

/** One meeting: details, status changes, notes and the Claude summary with its suggestions. */
export function MeetingDetail({meetingId, organizationId}: {meetingId: string; organizationId: string}) {
  const [meeting, setMeeting] = useState<MeetingView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => communicationsGet<MeetingView>(`/api/communications/meetings/${meetingId}`, "The meeting could not be loaded.")
    .then(result => { setMeeting(result); setError(null); }, problem => setError(errorMessage(problem, "The meeting could not be loaded."))), [meetingId]);
  useEffect(() => { void load(); }, [load]);
  async function act(key: string, path: string, body: unknown, success: string) {
    setBusy(key);
    try { await communicationsSend(path, organizationId, "POST", body); toast.success(success); }
    catch (problem) { toast.error(errorMessage(problem, "The request could not be completed.")); }
    finally { setBusy(null); void load(); }
  }
  if (error) return <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw aria-hidden />Try again</Button></div>;
  if (!meeting) return <div role="status" className="animate-pulse rounded-xl border p-6 text-sm text-muted-foreground">Loading the meeting…</div>;
  const who = meeting.lead ? {label: meeting.lead.fullName, href: `/leads/${meeting.lead.id}`} : meeting.contact ? {label: meeting.contact.fullName, href: `/contacts/${meeting.contact.id}`} : null;
  const scheduled = meeting.status === "SCHEDULED";
  const summary = meeting.summary;
  return <div className="space-y-5">
    <Card className="gap-4 py-5 shadow-xs ring-border"><CardHeader className="px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="space-y-1">
      <CardTitle role="heading" aria-level={2}>{meeting.title}</CardTitle>
      <CardDescription>{formatLeadDate(meeting.startsAt, true)} – {new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", hour: "2-digit", minute: "2-digit"}).format(new Date(meeting.endsAt))} (Dubai) · {MEETING_PROVIDER_LABELS[meeting.provider as MeetingProvider]}</CardDescription></div>
      <Badge variant={statusVariant(meeting.status)} data-testid="meeting-status">{MEETING_STATUS_LABELS[meeting.status as MeetingStatus]}</Badge></div></CardHeader>
      <CardContent className="space-y-4 px-5 text-sm">
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Customer</dt><dd>{who ? <Link className="font-medium text-primary hover:underline" href={who.href}>{who.label}</Link> : "—"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Organizer</dt><dd>{meeting.organizerMembership.userProfile?.displayName ?? "Team member"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Colleagues invited</dt><dd>{meeting.attendees.length ? meeting.attendees.map(row => row.membership.userProfile?.displayName ?? "Team member").join(", ") : "None"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">{meeting.meetingUrl ? "Link" : "Location"}</dt><dd>{meeting.meetingUrl
            ? <a href={meeting.meetingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">Open in {MEETING_PROVIDER_LABELS[meeting.provider as MeetingProvider]}<ExternalLink aria-hidden className="size-3.5" /></a>
            : meeting.location ?? "—"}</dd></div>
        </dl>
        {meeting.agenda && <div><h3 className="text-xs font-medium text-muted-foreground">Agenda</h3><p className="whitespace-pre-wrap" dir="auto">{meeting.agenda}</p></div>}
        {meeting.notes && <div><h3 className="text-xs font-medium text-muted-foreground">Notes</h3><p className="whitespace-pre-wrap" dir="auto" data-testid="meeting-notes">{meeting.notes}</p></div>}
        {meeting.canEdit && scheduled && <div className="flex flex-wrap gap-2 border-t pt-4">
          <CompleteMeeting meeting={meeting} organizationId={organizationId} onDone={() => void load()} />
          <EditMeeting meeting={meeting} organizationId={organizationId} onDone={() => void load()} />
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void act("no-show", `/api/communications/meetings/${meeting.id}/status`, {expectedRevision: meeting.revision, status: "NO_SHOW"}, "Marked as not attended.")}>Customer did not attend</Button>
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void act("cancel", `/api/communications/meetings/${meeting.id}/status`, {expectedRevision: meeting.revision, status: "CANCELLED"}, "Meeting cancelled.")}>Cancel meeting</Button>
        </div>}
      </CardContent></Card>

    {meeting.status === "COMPLETED" && <Card className="gap-4 py-5 shadow-xs ring-border"><CardHeader className="px-5"><div className="flex items-center gap-2"><Sparkles className="size-4 text-muted-foreground" aria-hidden /><CardTitle role="heading" aria-level={2}>Claude summary of the notes</CardTitle></div>
      <CardDescription>A draft from your notes; every point quotes them and anything not found is marked. Nothing is sent or changed on the customer&apos;s record.</CardDescription></CardHeader>
      <CardContent className="space-y-4 px-5">
        {!meeting.aiAnalysisEnabled ? <p className="text-sm text-muted-foreground">Claude summaries are off for your company. An owner or administrator can enable them in Calling settings.</p>
          : !summary ? <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!meeting.canSummarize || busy !== null} onClick={() => void act("summary", `/api/communications/meetings/${meeting.id}/summary`, {}, "Summary ready to review.")}>
              {busy === "summary" ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}Summarise the notes</Button>
            {!meeting.notes?.trim() && <p className="text-xs text-muted-foreground">Add notes when marking the meeting as held to summarise them.</p>}
          </div>
          : <article className="space-y-4" aria-label="Meeting summary">
            <div className="flex flex-wrap items-center gap-1.5 text-xs"><Badge variant="outline">{SUMMARY_CONFIDENCE[summary.overallConfidence]}</Badge>
              {summary.unverifiedCount > 0 && <Badge variant="destructive">{summary.unverifiedCount} unsupported {summary.unverifiedCount === 1 ? "point" : "points"}</Badge>}
              <span className="text-muted-foreground">{meeting.summarizedBy?.displayName} · {meeting.summarizedAt ? formatLeadDate(meeting.summarizedAt, true) : ""}</span></div>
            <SummarySections summary={summary} subject="meeting" />
            {summary.suggestions.length > 0 && <div className="space-y-2 border-t pt-3"><h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Suggested actions</h4>
              <ul className="space-y-2">{summary.suggestions.map((suggestion, index) => {
                const decision = meeting.decisions[String(index)];
                const path = `/api/communications/meetings/${meeting.id}/suggestions/${index}/decide`;
                const leadId = meeting.lead?.id ?? null;
                return <li key={index} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div className="min-w-0"><p className="text-sm font-medium">{suggestion.title}</p><p className="text-xs text-muted-foreground">{SUGGESTION_LABELS[suggestion.kind as SuggestionKind] ?? suggestion.kind} · {suggestion.text}{!suggestion.verified && " · not found in the notes"}</p></div>
                  {decision ? <Badge variant="outline">{decision.status === "ACCEPTED" ? "Accepted" : "Dismissed"}</Badge>
                    : meeting.canEdit && <div className="flex flex-wrap gap-1">
                      {FOLLOW_UP_KINDS.includes(suggestion.kind) && leadId && <AcceptFollowUp title={suggestion.title} path={path} organizationId={organizationId} onDone={() => void load()} />}
                      {suggestion.kind === "PROPOSAL_DRAFT" && leadId && <Link className={buttonVariants({variant: "outline", size: "sm"})} href={aiContentHref("CLIENT_PROPOSAL", undefined, [{kind: "leadId", id: leadId}])}
                        onClick={() => void communicationsSend(path, organizationId, "POST", {action: "ACCEPT"}).catch(() => undefined)}>Draft in Content Studio</Link>}
                      {suggestion.kind === "SCHEDULE_VIEWING" && leadId && <Link className={buttonVariants({variant: "outline", size: "sm"})} href={`/leads/${leadId}#lead-viewings`}
                        onClick={() => void communicationsSend(path, organizationId, "POST", {action: "ACCEPT"}).catch(() => undefined)}>Open viewings</Link>}
                      <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void act(`s${index}`, path, {action: "DISMISS"}, "Suggestion dismissed.")}>Dismiss</Button>
                    </div>}
                </li>;
              })}</ul></div>}
          </article>}
      </CardContent></Card>}
  </div>;
}
