"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent, type ReactElement } from "react";
import { CalendarClock, Loader2, Search, Video, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { communicationsSend, errorMessage } from "@/modules/communications/client";
import { Segmented } from "@/modules/communications/components/hub-ui";
import { fromDubaiDateTimeInput, LeadField, LeadFormMessage, selectClassName, textareaClassName, toDubaiDateTimeInput } from "@/modules/leads/components/lead-ui";
import type { SearchResult } from "@/modules/search/search-model";
import { DURATIONS, MAX_INVITEES, type VideoCallKind } from "../model";
import { useVideoCall } from "./call-provider";
import { ColleaguePicker } from "./colleague-picker";
import { savedDevices } from "./media";

export interface CallSubject { kind: "LEAD" | "CONTACT"; id: string; name: string }

/** Finds a lead or contact this person may see (the same search as the header). */
function ClientSearch({value, onChange}: {value: CallSubject | null; onChange: (subject: CallSubject | null) => void}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{query: string; items: (CallSubject & {detail: string})[]; error?: boolean} | null>(null);
  const trimmed = query.trim();
  useEffect(() => {
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?${new URLSearchParams({q: trimmed})}`, {credentials: "same-origin", cache: "no-store", signal: controller.signal}).then(async response => {
        const body = await response.json() as {data?: SearchResult};
        if (!response.ok || !body.data) throw new Error("search");
        setFound({query: trimmed, items: body.data.groups.flatMap(group => group.key === "leads" || group.key === "contacts" ? group.items.map(item => ({kind: group.key === "leads" ? "LEAD" as const : "CONTACT" as const, id: item.id, name: item.title, detail: `${group.key === "leads" ? "Lead" : "Contact"}${item.subtitle ? ` · ${item.subtitle}` : ""}`})) : [])});
      }).catch(() => { if (!controller.signal.aborted) setFound({query: trimmed, items: [], error: true}); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [trimmed]);
  if (value) return <div className="flex h-10 items-center justify-between gap-2 rounded-lg border bg-muted/40 pr-1 pl-3 text-sm"><span className="truncate font-medium">{value.name}</span><Button type="button" size="icon-sm" variant="ghost" aria-label="Choose someone else" onClick={() => onChange(null)}><X aria-hidden="true" /></Button></div>;
  const current = trimmed.length >= 2 && found?.query === trimmed ? found : null;
  return <LeadField id={id} label="Lead or contact (optional)" hint="Links the call to their record and adds it to the timeline.">
    <div className="relative"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input id={id} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name or phone" autoComplete="off" className="h-10 pl-9" /></div>
    {trimmed.length >= 2 && <ul className="max-h-44 overflow-y-auto rounded-lg border p-1" aria-label="Search results">
      {!current ? <li role="status" className="px-2 py-2 text-sm text-muted-foreground">Searching…</li> : current.items.length ? current.items.map(item => <li key={`${item.kind}:${item.id}`}><button type="button" onClick={() => { onChange({kind: item.kind, id: item.id, name: item.name}); setQuery(""); }} className="w-full rounded-md px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:bg-muted"><span className="block truncate text-sm font-medium">{item.name}</span><span className="block truncate text-xs text-muted-foreground">{item.detail}</span></button></li>)
        : <li className="px-2 py-2 text-sm text-muted-foreground">{current.error ? "Search is unavailable right now." : "No matching lead or contact."}</li>}
    </ul>}
  </LeadField>;
}

function NewCallForm({organizationId, me, subject, initialKind, initialWhen, onDone}: {organizationId: string; me: string; subject?: CallSubject; initialKind: VideoCallKind; initialWhen: "NOW" | "LATER"; onDone: () => void}) {
  const router = useRouter();
  const {join} = useVideoCall();
  const id = useId();
  const [requestId] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<VideoCallKind>(initialKind);
  const [when, setWhen] = useState(initialWhen);
  const [client, setClient] = useState<CallSubject | null>(subject ?? null);
  const [title, setTitle] = useState("");
  const [invitees, setInvitees] = useState<string[]>([]);
  // The next full half hour, in Dubai time.
  const [startsAt, setStartsAt] = useState(() => toDubaiDateTimeInput(new Date(Math.ceil((Date.now() + 10 * 60_000) / 1_800_000) * 1_800_000).toISOString()));
  const [duration, setDuration] = useState(30);
  const [agenda, setAgenda] = useState("");
  const [waitingRoom, setWaitingRoom] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const defaultTitle = kind === "TEAM" ? "Team call" : client ? `Call with ${client.name}` : "Client call";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (when === "LATER" && !startsAt) { setError("Choose a date and time."); return; }
    setBusy(true); setError("");
    try {
      const linked = kind === "CLIENT" ? client : null;
      const created = await communicationsSend<{id: string; notInvited: number}>("/api/video/calls", organizationId, "POST", {
        requestId, kind, title: (title.trim() || defaultTitle).slice(0, 160), leadId: linked?.kind === "LEAD" ? linked.id : null, contactId: linked?.kind === "CONTACT" ? linked.id : null,
        inviteeIds: invitees, startsAt: when === "LATER" ? fromDubaiDateTimeInput(startsAt) : null, durationMinutes: duration, agenda: when === "LATER" ? agenda : null, waitingRoom,
      }, "The video call could not be created.");
      if (created.notInvited) toast.warning(created.notInvited === 1 ? "One colleague could not be invited." : `${created.notInvited} colleagues could not be invited.`);
      if (when === "NOW") await join(created.id, organizationId, {audio: true, video: true, ...savedDevices()}); else toast.success("Video call scheduled.");
      onDone();
      router.push(`/video/${created.id}`);
    } catch (problem) { setError(errorMessage(problem, "The video call could not be created.")); } finally { setBusy(false); }
  }

  return <form onSubmit={event => void submit(event)} className="space-y-4">
    <div className="flex flex-wrap gap-3">
      {!subject && <Segmented label="Who the call is with" value={kind} onChange={setKind} options={[{value: "TEAM", label: "Team"}, {value: "CLIENT", label: "Client"}]} />}
      <Segmented label="When" value={when} onChange={setWhen} options={[{value: "NOW", label: "Start now"}, {value: "LATER", label: "Schedule"}]} />
    </div>
    {kind === "CLIENT" && !subject && <ClientSearch value={client} onChange={setClient} />}
    <LeadField id={`${id}-title`} label="Title"><Input id={`${id}-title`} value={title} maxLength={160} placeholder={defaultTitle} onChange={event => setTitle(event.target.value)} className="h-10" /></LeadField>
    {when === "LATER" && <><div className="grid gap-3 sm:grid-cols-2">
      <LeadField id={`${id}-start`} label="Date and time (Dubai)"><Input id={`${id}-start`} type="datetime-local" required value={startsAt} onChange={event => setStartsAt(event.target.value)} className="h-10 appearance-none" /></LeadField>
      <LeadField id={`${id}-length`} label="Length"><select id={`${id}-length`} className={selectClassName} value={duration} onChange={event => setDuration(Number(event.target.value))}>{DURATIONS.map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</select></LeadField>
    </div><LeadField id={`${id}-agenda`} label="Agenda (optional)"><textarea id={`${id}-agenda`} className={textareaClassName} maxLength={2000} value={agenda} onChange={event => setAgenda(event.target.value)} /></LeadField></>}
    <div className="space-y-2"><p className="text-xs font-medium">Colleagues{invitees.length > 0 && ` (${invitees.length})`}</p><ColleaguePicker selected={invitees} onChange={setInvitees} exclude={[me]} max={MAX_INVITEES} />
      <p className="text-xs leading-5 text-muted-foreground">{when === "NOW" ? "Their EstateOS rings when the call starts." : "They get a notification with the time."}</p></div>
    {kind === "CLIENT" && <label className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5 text-sm"><span>Guests wait until you let them in</span><Switch aria-label="Guests wait until you let them in" checked={waitingRoom} onCheckedChange={setWaitingRoom} /></label>}
    {kind === "CLIENT" && !subject && <p className="text-xs leading-5 text-muted-foreground">{when === "NOW" ? "The link for your client appears as soon as the call starts." : "The link for your client is on the call page once it is scheduled."}</p>}
    <LeadFormMessage message={error} />
    <div className="sticky -bottom-4 -mx-4 -mb-4 flex gap-2 border-t bg-popover px-4 py-3 *:flex-1 sm:-bottom-5 sm:-mx-5 sm:-mb-5 sm:justify-end sm:px-5 sm:*:flex-none"><Button type="button" size="lg" variant="ghost" onClick={onDone}>Cancel</Button>
      <Button type="submit" size="lg" disabled={busy}>{busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : when === "NOW" ? <Video aria-hidden="true" /> : <CalendarClock aria-hidden="true" />}{when === "NOW" ? "Start call" : "Schedule call"}</Button></div>
  </form>;
}

export function NewCallDialog({organizationId, me, subject, kind = subject ? "CLIENT" : "TEAM", when = "NOW", trigger}: {organizationId: string; /** This member, who is not offered as a colleague. */ me: string; subject?: CallSubject; kind?: VideoCallKind; when?: "NOW" | "LATER"; trigger: ReactElement}) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={trigger} />
    <DialogContent className="max-h-[calc(100dvh-2rem)] scroll-pb-20 overflow-y-auto overscroll-contain p-4 sm:max-w-lg sm:p-5">
      <DialogHeader><DialogTitle className="pr-8 leading-snug wrap-anywhere">{subject ? `Video call with ${subject.name}` : "New video call"}</DialogTitle><DialogDescription>{kind === "CLIENT" || subject ? "You get a link to share. Clients join from their browser." : "Talk face to face with your team or a client."}</DialogDescription></DialogHeader>
      {open && <NewCallForm organizationId={organizationId} me={me} subject={subject} initialKind={kind} initialWhen={when} onDone={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}
