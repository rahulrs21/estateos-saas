"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bell, Check, Hand, Loader2, Mic, MicOff, MoreVertical, Send, UserMinus, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { LeadAvatar } from "@/modules/leads/components/lead-ui";
import { formatDubaiTime } from "@/modules/leads/format-date";
import { MAX_INVITEES, memberIdentity } from "../model";
import type { VideoCallView } from "../server/service";
import { ClientLink } from "./client-link";
import { ColleaguePicker } from "./colleague-picker";
import { MAX_CHAT, type ChatLine, type Person } from "./use-room";

/** What staff can do in a call. Guests get none of this; the server checks every action again. */
export interface StaffTools {
  call: VideoCallView; organizationId: string; busy: string | null;
  decide: (guestId: string, decision: "ADMIT" | "DENY") => void;
  moderate: (person: Person, action: "MUTE" | "REMOVE") => void;
  invite: (membershipIds: string[]) => Promise<boolean>;
  end: () => void;
  setCall: (call: VideoCallView) => void;
}

const roleLabel = {HOST: "Host", MEMBER: "", GUEST: "Guest"} as const;
const heading = "text-xs font-medium text-muted-foreground";

export function WaitingGuests({staff}: {staff: StaffTools}) {
  return <ul className="space-y-2">{staff.call.waiting.map(guest => <li key={guest.id} className="flex items-center gap-2.5">
    <LeadAvatar name={guest.name} /><span className="min-w-0 flex-1 truncate text-sm font-medium">{guest.name}</span>
    <Button size="sm" disabled={staff.busy === guest.id} onClick={() => staff.decide(guest.id, "ADMIT")}><Check aria-hidden="true" />Let in</Button>
    <Button size="icon-sm" variant="ghost" aria-label={`Refuse ${guest.name}`} disabled={staff.busy === guest.id} onClick={() => staff.decide(guest.id, "DENY")}><X aria-hidden="true" /></Button>
  </li>)}</ul>;
}

export function PeoplePanel({people, hands, staff}: {people: Person[]; hands: readonly string[]; staff?: StaffTools}) {
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const here = new Set(people.map(person => person.identity));
  const away = staff?.call.invitees.filter(row => !here.has(memberIdentity(row.membershipId))) ?? [];
  return <div className="min-w-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
    {staff && staff.call.waiting.length > 0 && <section className="space-y-2.5"><h3 className={heading}>Waiting to join</h3><WaitingGuests staff={staff} /></section>}
    <section className="space-y-2.5"><h3 className={heading}>In the call ({people.length})</h3>
      <ul className="space-y-1">{people.map(person => <li key={person.identity} className="flex min-h-9 items-center gap-2.5">
        <LeadAvatar name={person.name} />
        <span className="min-w-0 flex-1 truncate text-sm">{person.name}{person.local && " (you)"}{roleLabel[person.role] && <span className="ml-2 text-xs text-muted-foreground">{roleLabel[person.role]}</span>}</span>
        {hands.includes(person.identity) && <Hand className="size-4 shrink-0 text-amber-400" aria-label="Hand raised" />}
        {person.micOn ? <Mic className="size-4 shrink-0 text-muted-foreground" aria-label="Microphone on" /> : <MicOff className="size-4 shrink-0 text-red-400" aria-label="Microphone off" />}
        {staff?.call.canManage && !person.local && <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`Options for ${person.name}`} />}><MoreVertical aria-hidden="true" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="dark w-48">
            <DropdownMenuItem disabled={!person.micOn} onClick={() => staff.moderate(person, "MUTE")}><MicOff aria-hidden="true" />Mute</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => staff.moderate(person, "REMOVE")}><UserMinus aria-hidden="true" />Remove from call</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>}
      </li>)}</ul></section>
    {staff && <section className="space-y-2.5">
      <div className="flex items-center justify-between"><h3 className={heading}>Colleagues</h3>{!adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><UserPlus aria-hidden="true" />Invite</Button>}</div>
      {adding && <div className="space-y-2"><ColleaguePicker selected={chosen} onChange={setChosen} max={MAX_INVITEES} exclude={[staff.call.me.membershipId, staff.call.host.membershipId, ...staff.call.invitees.map(row => row.membershipId)]} />
        <div className="flex gap-2"><Button size="sm" disabled={!chosen.length || staff.busy === "invite"} onClick={() => void staff.invite(chosen).then(done => { if (done) { setChosen([]); setAdding(false); } })}>{staff.busy === "invite" && <Loader2 className="animate-spin" aria-hidden="true" />}Call now</Button>
          <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setChosen([]); }}>Cancel</Button></div></div>}
      {away.length > 0 && <ul className="space-y-1">{away.map(row => <li key={row.membershipId} className="flex min-h-9 items-center gap-2.5"><LeadAvatar name={row.name} className="opacity-60" />
        <span className="min-w-0 flex-1 truncate text-sm">{row.name}<span className="ml-2 text-xs text-muted-foreground">{row.ringing ? "Ringing…" : row.status === "DECLINED" ? "Declined" : row.joinedAt ? "Left" : "Not here yet"}</span></span>
        {!row.ringing && <Button size="sm" variant="ghost" disabled={staff.busy === "invite"} onClick={() => void staff.invite([row.membershipId])}><Bell aria-hidden="true" />Ring</Button>}
      </li>)}</ul>}
    </section>}
    {staff && (staff.call.link || staff.call.canManage) && <section className="space-y-2.5"><h3 className={heading}>Client link</h3><ClientLink call={staff.call} organizationId={staff.organizationId} onChange={staff.setCall} /></section>}
  </div>;
}

/** Chat lives only while the call is open: it is sent through the room and never stored. */
export function ChatPanel({lines, onSend}: {lines: ChatLine[]; onSend: (text: string) => Promise<boolean>}) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({block: "end"}); }, [lines.length]);
  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText("");
    if (!await onSend(message)) setText(current => current || message);
  }
  return <>
    <div className="min-w-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4" role="log" aria-label="Chat messages">
      {!lines.length && <p className="py-8 text-center text-sm text-muted-foreground">Messages are seen by everyone in the call and are not saved.</p>}
      {lines.map(line => <div key={line.id} className={cn("flex flex-col gap-1", line.mine && "items-end")}>
        <p className="text-[11px] text-muted-foreground">{line.mine ? "You" : line.name}{line.role === "GUEST" && !line.mine && " (guest)"} · {formatDubaiTime(new Date(line.at).toISOString())}</p>
        <p dir="auto" className={cn("max-w-[85%] rounded-lg px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap", line.mine ? "bg-primary text-primary-foreground" : "bg-muted")}>{line.text}</p>
      </div>)}
      <div ref={end} />
    </div>
    <form onSubmit={event => void submit(event)} className="flex items-end gap-2 border-t p-3">
      <textarea value={text} maxLength={MAX_CHAT} rows={1} onChange={event => setText(event.target.value)} aria-label="Message" placeholder="Write to everyone" dir="auto"
        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); } }}
        className="max-h-28 min-h-9 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-base outline-none field-sizing-content focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 sm:text-sm" />
      <Button type="submit" size="icon-lg" aria-label="Send" disabled={!text.trim()}><Send aria-hidden="true" /></Button>
    </form>
  </>;
}
