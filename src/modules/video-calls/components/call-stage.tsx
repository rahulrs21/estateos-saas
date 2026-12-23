"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, CameraOff, ChevronDown, Copy, Hand, ImageIcon, LayoutGrid, Loader2, Maximize2, MessageCircle, MessageSquare, Mic, MicOff, Minimize2, MonitorUp, PhoneOff, Settings2, SwitchCamera, UserRoundCheck, Users, Volume2, X } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLiveClock } from "@/components/layout/use-live-clock";
import { cn } from "@/lib/utils";
import { LeadField, selectClassName } from "@/modules/leads/components/lead-ui";
import { BackgroundPicker } from "./background-picker";
import { ChatPanel, PeoplePanel, WaitingGuests, type StaffTools } from "./call-panels";
import { copyText } from "./client-link";
import { canChooseSpeaker, canShareScreen, type MediaChoice } from "./media";
import { KNOCK_TONE, playTone } from "./ringtone";
import { useRoom, type LeaveReason, type RoomState } from "./use-room";
import { MAX_VOLUME } from "./sound";
import { RoomAudio, VideoTile, type Tile } from "./video-tile";

function Elapsed({since}: {since: string | null}) {
  const now = useLiveClock();
  if (!since || !now) return null;
  const seconds = Math.max(0, Math.floor((now.getTime() - Date.parse(since)) / 1000)), two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return <span className="tabular-nums" aria-label="Call length">{hours ? `${hours}:` : ""}{two(Math.floor(seconds / 60) % 60)}:{two(seconds % 60)}</span>;
}

/** Sharing on a phone, where no browser can share the screen: a photo, or the back camera. */
function PhoneShare({room, sharing}: {room: RoomState; sharing: boolean}) {
  const file = useRef<HTMLInputElement>(null);
  const circle = "grid size-10 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white sm:size-11 [&_svg]:size-5";
  return <>
    <input ref={file} type="file" accept="image/*" hidden aria-label="Photo to share" onChange={event => { const chosen = event.target.files?.[0]; event.target.value = ""; if (chosen) void room.sharePhoto(chosen); }} />
    {sharing ? <Control label="Stop sharing" on onClick={() => void room.toggleScreen()}><MonitorUp /></Control>
      : <DropdownMenu><DropdownMenuTrigger render={<button type="button" aria-label="Share" title="Share" className={cn(circle, "bg-zinc-800 text-white hover:bg-zinc-700")} />}><MonitorUp aria-hidden="true" /></DropdownMenuTrigger>
        <DropdownMenuContent align="center" side="top" className="dark w-64">
          <DropdownMenuItem onClick={() => file.current?.click()}><ImageIcon aria-hidden="true" />Share a photo</DropdownMenuItem>
          <DropdownMenuItem onClick={() => void room.flipCamera()}><SwitchCamera aria-hidden="true" />{room.rearCamera ? "Use the front camera" : "Show with the back camera"}</DropdownMenuItem>
          <DropdownMenuSeparator /><p className="px-2 py-1.5 text-xs leading-5 text-muted-foreground">Phone browsers cannot share the screen. Join from a computer to do that.</p>
        </DropdownMenuContent></DropdownMenu>}
  </>;
}

function Control({label, on, danger, badge, onClick, children, className, showLabel = true}: {label: string; on?: boolean; danger?: boolean; badge?: number; onClick: () => void; children: ReactNode; className?: string; showLabel?: boolean}) {
  return <button type="button" onClick={onClick} aria-label={label} aria-pressed={on} title={label} className={cn("group relative flex flex-col items-center gap-1 text-[11px] text-zinc-300 outline-none", className)}>
    <span className={cn("grid size-10 place-items-center rounded-full transition-colors sm:size-11 group-focus-visible:ring-2 group-focus-visible:ring-white [&_svg]:size-5", danger ? "bg-red-600 text-white group-hover:bg-red-700" : on ? "bg-white text-zinc-900 group-hover:bg-zinc-200" : "bg-zinc-800 text-white group-hover:bg-zinc-700")}>{children}</span>
    {showLabel && <span className="hidden md:block" aria-hidden="true">{label}</span>}
    {Boolean(badge) && <span className="absolute -top-1 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular-nums">{badge}</span>}
  </button>;
}

function DevicePanel({room}: {room: RoomState}) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    let active = true;
    const load = () => navigator.mediaDevices?.enumerateDevices().then(list => { if (active) setDevices(list); }, () => undefined);
    void load();
    navigator.mediaDevices?.addEventListener("devicechange", load);
    return () => { active = false; navigator.mediaDevices?.removeEventListener("devicechange", load); };
  }, []);
  const picker = (kind: MediaDeviceKind, label: string, value: string) => {
    const list = devices.filter(device => device.kind === kind && device.deviceId);
    return <LeadField id={`call-${kind}`} label={label}><select id={`call-${kind}`} className={selectClassName} disabled={!list.length} value={value || list[0]?.deviceId || ""} onChange={event => void room.chooseDevice(kind, event.target.value)}>
      {list.length ? list.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `${label} ${index + 1}`}</option>) : <option value="">None found</option>}</select></LeadField>;
  };
  return <div className="min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
    {picker("audioinput", "Microphone", room.devices.microphoneId)}{picker("videoinput", "Camera", room.devices.cameraId)}{canChooseSpeaker() && picker("audiooutput", "Speaker", room.devices.speakerId)}
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-medium"><label htmlFor="call-volume">Call volume</label><output htmlFor="call-volume" className="text-muted-foreground tabular-nums">{room.volume}%</output></div>
      <input id="call-volume" type="range" min={0} max={MAX_VOLUME} step={10} value={room.volume} onChange={event => room.changeVolume(Number(event.target.value))} className="w-full accent-primary" />
      <p className="text-xs leading-5 text-muted-foreground">How loud other people are for you. If it is still quiet, turn up the volume of your device.</p>
    </div>
    <BackgroundPicker value={room.background} busy={room.backgroundBusy} onChange={id => void room.chooseBackground(id)} />
    <p className="border-t pt-4 text-xs leading-5 text-muted-foreground">Shortcuts: M microphone, V camera, H raise hand.</p>
  </div>;
}

/** Columns that keep tiles large for the number of people. */
const columns = (count: number) => count <= 1 ? "grid-cols-1" : count === 2 ? "grid-cols-1 sm:grid-cols-2" : count <= 4 ? "grid-cols-2" : count <= 9 ? "grid-cols-2 md:grid-cols-3" : "grid-cols-2 md:grid-cols-3 xl:grid-cols-4";

type Panel = "chat" | "people" | "devices" | null;

/** The call itself: full screen, or a small floating window while the person works elsewhere in the CRM. */
export function CallStage({title, subtitle, startedAt, connection, media, onLeave, onRefresh, staff, minimised = false, onMinimise}: {
  title: string; subtitle: string; startedAt: string | null; connection: {url: string; token: string}; media: MediaChoice;
  onLeave: (reason: LeaveReason) => void; onRefresh?: () => void; staff?: StaffTools; minimised?: boolean; onMinimise?: (minimised: boolean) => void;
}) {
  const room = useRoom({connection, media, onLeave, onRefresh});
  const [panel, setPanel] = useState<Panel>(null);
  const [layout, setLayout] = useState<"grid" | "speaker">("grid");
  const [pinned, setPinned] = useState<string | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [linkSmall, setLinkSmall] = useState(false);
  const me = room.people.find(person => person.local);
  const chatOpen = panel === "chat" && !minimised;
  if (chatOpen && readCount !== room.chat.length) setReadCount(room.chat.length);
  const unread = chatOpen ? 0 : room.chat.slice(readCount).filter(line => !line.mine).length;
  const waiting = staff?.call.waiting.length ?? 0;

  const lastWaiting = useRef(0);
  useEffect(() => { if (waiting > lastWaiting.current) void playTone(KNOCK_TONE); lastWaiting.current = waiting; }, [waiting]);

  // Leaving the page would drop the call, so the browser asks first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const {toggleMic, toggleCamera, toggleHand} = room;
  useEffect(() => {
    if (minimised) return;
    const press = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || target?.closest("input,textarea,select,[contenteditable=true],[role=menu]")) return;
      const key = event.key.toLowerCase();
      if (key === "m") void toggleMic(); else if (key === "v") void toggleCamera(); else if (key === "h") toggleHand();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [minimised, toggleMic, toggleCamera, toggleHand]);

  // Behind the full-screen call the page must not scroll.
  useEffect(() => {
    if (minimised) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, [minimised]);

  const tiles: Tile[] = room.people.flatMap(person => [...(person.screen ? [{key: `${person.identity}:screen`, person, source: "screen" as const}] : []), {key: `${person.identity}:camera`, person, source: "camera" as const}]);
  const remote = tiles.filter(tile => !tile.person.local);
  const speaking = remote.find(tile => tile.source === "camera" && tile.person.identity === room.speaker) ?? remote.find(tile => tile.source === "camera");
  const focus = tiles.find(tile => tile.key === pinned) ?? tiles.find(tile => tile.source === "screen" && !tile.person.local) ?? (layout === "speaker" ? speaking : undefined);
  const link = staff?.call.kind === "CLIENT" ? staff.call.link : null;
  const alone = room.status === "connected" && room.people.length === 1;
  const tile = (item: Tile, compact = false, className?: string) => <VideoTile key={item.key} tile={item} compact={compact} className={className} hand={room.hands.includes(item.person.identity)} pinned={pinned === item.key}
    onPin={tiles.length > 1 ? () => setPinned(pinned === item.key ? null : item.key) : undefined} />;
  const togglePanel = (next: Exclude<Panel, null>) => setPanel(panel === next ? null : next);
  const micLabel = me?.micOn ? "Mute" : "Unmute", cameraLabel = me?.cameraOn ? "Stop video" : "Start video";

  if (minimised) {
    const main = focus ?? speaking ?? tiles[0];
    return <section aria-label={`Video call: ${title}`} data-testid="call-mini" className="dark fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 w-64 overflow-hidden rounded-xl bg-zinc-950 text-zinc-50 shadow-xl ring-1 ring-black/20 md:right-5 md:bottom-5 md:w-72 dark:ring-white/15">
      <RoomAudio tracks={room.audio} />
      <button type="button" onClick={() => onMinimise?.(false)} aria-label="Return to the call" className="relative block aspect-video w-full outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset">
        {main ? <VideoTile tile={main} compact hand={false} pinned={false} className="size-full rounded-none ring-0" /> : <Loader2 className="absolute inset-0 m-auto size-5 animate-spin" aria-label="Connecting" />}
        <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-md bg-black/60"><Maximize2 className="size-3.5" aria-hidden="true" /></span>
      </button>
      {waiting > 0 && <button type="button" onClick={() => { setPanel("people"); onMinimise?.(false); }} className="w-full bg-primary px-3 py-1.5 text-left text-xs font-medium text-primary-foreground">{waiting === 1 ? `${staff!.call.waiting[0].name} is waiting to join` : `${waiting} guests are waiting to join`}</button>}
      <div className="flex items-center gap-1.5 p-2"><div className="min-w-0 flex-1 px-1 text-xs"><p className="truncate font-medium">{title}</p><p className="text-zinc-400">{room.status === "connected" ? <Elapsed since={startedAt} /> : "Connecting…"}</p></div>
        <button type="button" aria-label={micLabel} onClick={() => void toggleMic()} className={cn("grid size-9 place-items-center rounded-full", me?.micOn ? "bg-zinc-800 hover:bg-zinc-700" : "bg-red-600 hover:bg-red-700")}>{me?.micOn ? <Mic className="size-4" /> : <MicOff className="size-4" />}</button>
        <button type="button" aria-label="Leave call" onClick={room.leave} className="grid size-9 place-items-center rounded-full bg-red-600 hover:bg-red-700"><PhoneOff className="size-4" /></button></div>
    </section>;
  }

  return <section role="dialog" aria-modal="false" aria-label={`Video call: ${title}`} data-testid="call-stage" data-status={room.status} className="dark fixed inset-0 z-50 flex h-dvh flex-col bg-zinc-950 text-zinc-50">
    <RoomAudio tracks={room.audio} />
    <header className="flex h-14 shrink-0 items-center gap-3 px-3 sm:px-4">
      <Brand compact className="hidden sm:inline-flex" />
      <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-semibold">{title}</h2><p className="flex gap-1.5 truncate text-xs text-zinc-400"><span className="truncate">{subtitle}</span>{startedAt && <><span aria-hidden="true">·</span><Elapsed since={startedAt} /></>}</p></div>
      <Button size="icon-lg" variant="ghost" aria-label={layout === "grid" ? "Show the speaker large" : "Show everyone the same size"} title={layout === "grid" ? "Speaker view" : "Grid view"} aria-pressed={layout === "speaker"} onClick={() => { setLayout(layout === "grid" ? "speaker" : "grid"); setPinned(null); }}>{layout === "grid" ? <UserRoundCheck aria-hidden="true" /> : <LayoutGrid aria-hidden="true" />}</Button>
      <Button size="icon-lg" variant="ghost" aria-label="Camera and sound settings" title="Settings" aria-pressed={panel === "devices"} onClick={() => togglePanel("devices")}><Settings2 aria-hidden="true" /></Button>
      {onMinimise && <Button size="icon-lg" variant="ghost" aria-label="Minimise the call" title="Minimise" onClick={() => onMinimise(true)}><Minimize2 aria-hidden="true" /></Button>}
    </header>

    <div className="relative flex min-h-0 flex-1 gap-3 px-3 sm:px-4">
      <div className="relative min-w-0 flex-1">
        {room.status === "connecting" ? <div role="status" className="grid size-full place-items-center text-sm text-zinc-300"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Joining the call…</span></div>
          : focus ? <div className="flex size-full flex-col gap-3 lg:flex-row"><div className="relative min-h-0 flex-1">{tile(focus, false, "size-full")}</div>
            {tiles.length > 1 && <div className="flex shrink-0 gap-2 overflow-x-auto p-0.5 lg:w-52 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">{tiles.filter(item => item.key !== focus.key).map(item => tile(item, true, "aspect-video h-20 shrink-0 lg:h-auto lg:w-full"))}</div>}</div>
          : <div className={cn("grid size-full gap-3 overflow-y-auto p-0.5", columns(tiles.length), tiles.length > 12 ? "auto-rows-[minmax(9rem,1fr)]" : "auto-rows-fr")}>{tiles.map(item => tile(item, false, tiles.length === 2 ? "sm:aspect-4/3 sm:max-h-full sm:self-center" : undefined))}</div>}
        <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex flex-col items-center gap-2 px-3 *:pointer-events-auto">
          {room.status === "reconnecting" && <p role="status" className="flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-sm font-medium text-zinc-950"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Connection lost. Reconnecting…</p>}
          {room.audioBlocked && <Button onClick={room.unlockAudio}><Volume2 aria-hidden="true" />Turn on sound</Button>}
          {staff && waiting > 0 && panel !== "people" && <div role="alert" data-testid="waiting-card" className="w-full max-w-sm space-y-2.5 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"><p className="text-xs font-medium text-muted-foreground">Waiting to join</p><WaitingGuests staff={staff} /></div>}
          {alone && !waiting && panel !== "people" && link && staff && linkSmall && <div data-testid="share-link-small" className="flex items-center gap-1 rounded-full border bg-popover py-1 pr-1 pl-3 text-popover-foreground shadow-lg">
            <span className="text-xs font-medium">Client link</span>
            <Button size="icon" variant="ghost" className="rounded-full" aria-label="Copy the client link" title="Copy link" onClick={() => void copyText(link, "Link copied.")}><Copy aria-hidden="true" /></Button>
            <Button size="icon" variant="ghost" className="rounded-full" aria-label="Maximise the client link" title="Maximise" aria-expanded={false} onClick={() => setLinkSmall(false)}><Maximize2 aria-hidden="true" /></Button></div>}
          {alone && !waiting && panel !== "people" && link && staff && !linkSmall && <div data-testid="share-link" className="w-full max-w-md space-y-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg">
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-sm font-semibold">Send this link to your client</p><p className="text-xs leading-5 text-muted-foreground">They join from their browser, with no app or account.</p></div>
              <Button size="icon" variant="ghost" className="-mt-1.5 -mr-1.5 shrink-0" aria-label="Minimise the client link" title="Minimise" aria-expanded={true} onClick={() => setLinkSmall(true)}><Minimize2 aria-hidden="true" /></Button></div>
            <p className="truncate rounded-lg border bg-muted/40 px-3 py-2 text-xs select-all">{link}</p>
            <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => void copyText(link, "Link copied.")}><Copy aria-hidden="true" />Copy link</Button>
              {staff.call.inviteText && <a className={buttonVariants({size: "sm", variant: "outline"})} href={`https://wa.me/?text=${encodeURIComponent(staff.call.inviteText)}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a>}
              <Button size="sm" variant="ghost" onClick={() => setPanel("people")}>Invite a colleague</Button></div></div>}
          {alone && !waiting && !link && <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl bg-black/60 px-4 py-2.5 text-sm"><span>You are the only one here.</span>{staff && <Button size="sm" variant="secondary" onClick={() => setPanel("people")}>Invite people</Button>}</div>}
        </div>
      </div>
      {panel && <aside aria-label={panel === "chat" ? "Chat" : panel === "people" ? "People" : "Settings"} className="absolute inset-0 z-20 flex flex-col overflow-hidden bg-card text-card-foreground sm:inset-y-0 sm:right-4 sm:left-auto sm:w-80 sm:rounded-xl sm:border lg:static lg:w-88 lg:shrink-0">
        <div className="flex h-12 shrink-0 items-center justify-between border-b pr-2 pl-4"><h3 className="text-sm font-semibold">{panel === "chat" ? "Chat" : panel === "people" ? "People" : "Settings"}</h3><Button size="icon" variant="ghost" aria-label="Close panel" onClick={() => setPanel(null)}><X aria-hidden="true" /></Button></div>
        {panel === "chat" ? <ChatPanel lines={room.chat} onSend={room.sendChat} /> : panel === "people" ? <PeoplePanel people={room.people} hands={room.hands} staff={staff} /> : <DevicePanel room={room} />}
      </aside>}
    </div>

    <footer className="flex shrink-0 items-start justify-center gap-0.5 px-1 pt-3 min-[360px]:gap-1.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:gap-4">
      <Control label={micLabel} danger={!me?.micOn} onClick={() => void toggleMic()}>{me?.micOn ? <Mic /> : <MicOff />}</Control>
      <Control label={cameraLabel} danger={!me?.cameraOn} onClick={() => void toggleCamera()}>{me?.cameraOn ? <Camera /> : <CameraOff />}</Control>
      {!canShareScreen() ? <PhoneShare room={room} sharing={Boolean(me?.screen)} /> : <Control label={me?.screen ? "Stop sharing" : "Share screen"} on={Boolean(me?.screen)} onClick={() => void room.toggleScreen()}><MonitorUp /></Control>}
      <Control label={me && room.hands.includes(me.identity) ? "Lower hand" : "Raise hand"} on={Boolean(me && room.hands.includes(me.identity))} onClick={toggleHand}><Hand /></Control>
      <Control label="Chat" on={panel === "chat"} badge={unread} onClick={() => togglePanel("chat")}><MessageSquare /></Control>
      <Control label="People" on={panel === "people"} badge={waiting} onClick={() => togglePanel("people")}><Users /></Control>
      <div className="flex items-start gap-1">
        <Control label="Leave" danger onClick={room.leave}><PhoneOff /></Control>
        {staff?.call.canManage && <DropdownMenu><DropdownMenuTrigger render={<button type="button" aria-label="More ways to leave" className="grid h-11 w-5 place-items-center rounded-md text-zinc-300 min-[360px]:w-6 outline-none hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-white" />}><ChevronDown className="size-4 rotate-180" aria-hidden="true" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="dark w-56"><DropdownMenuItem onClick={room.leave}><PhoneOff aria-hidden="true" />Leave, others continue</DropdownMenuItem><DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setConfirmEnd(true)}><X aria-hidden="true" />End call for everyone</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
      </div>
    </footer>
    {confirmEnd && staff && <div className="absolute inset-0 z-30 grid place-items-center bg-black/60 p-4"><div role="alertdialog" aria-label="End the call for everyone?" className="w-full max-w-sm space-y-4 rounded-xl border bg-popover p-5 text-popover-foreground">
      <div className="space-y-1"><h3 className="font-semibold">End the call for everyone?</h3><p className="text-sm text-muted-foreground">Everyone is disconnected, and the client link stops working.</p></div>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirmEnd(false)}>Keep talking</Button><Button autoFocus className="bg-red-600 text-white hover:bg-red-700" disabled={staff.busy === "end"} onClick={() => { staff.end(); setConfirmEnd(false); }}>End call</Button></div>
    </div></div>}
  </section>;
}
