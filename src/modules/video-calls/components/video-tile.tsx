"use client";

import { useEffect, useRef } from "react";
import type { Track } from "livekit-client";
import { Hand, MicOff, Pin, PinOff, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { LeadAvatar } from "@/modules/leads/components/lead-ui";
import type { Person } from "./use-room";

export function VideoTrack({track, mirror = false, fit = "cover", label}: {track: Track; mirror?: boolean; fit?: "cover" | "contain"; label: string}) {
  const element = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = element.current;
    if (!video) return;
    track.attach(video);
    return () => { track.detach(video); };
  }, [track]);
  return <video ref={element} autoPlay playsInline muted aria-label={label} className={cn("absolute inset-0 size-full", fit === "cover" ? "object-cover" : "object-contain", mirror && "-scale-x-100")} />;
}

function AudioTrack({track}: {track: Track}) {
  const element = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = element.current;
    if (!audio) return;
    track.attach(audio);
    return () => { track.detach(audio); };
  }, [track]);
  return <audio ref={element} autoPlay />;
}
/** Everyone else's sound. Rendered once, whatever the layout, so changing the view never interrupts it. */
export function RoomAudio({tracks}: {tracks: {id: string; track: Track}[]}) {
  return <div hidden>{tracks.map(({id, track}) => <AudioTrack key={id} track={track} />)}</div>;
}

export interface Tile { key: string; person: Person; source: "camera" | "screen" }

export function VideoTile({tile, hand, pinned, onPin, compact = false, className}: {tile: Tile; hand: boolean; pinned: boolean; onPin?: () => void; compact?: boolean; className?: string}) {
  const {person, source} = tile, screen = source === "screen", track = screen ? person.screen : person.camera;
  const name = screen ? (person.local ? "Your screen" : `${person.name}'s screen`) : person.local ? `${person.name} (you)` : person.name;
  return <div data-testid="video-tile" data-person={person.identity} data-source={source} className={cn("group/tile relative min-h-0 min-w-0 overflow-hidden rounded-xl bg-zinc-800 ring-1 ring-white/10", person.speaking && !screen && "ring-2 ring-teal-400", className)}>
    {track ? <VideoTrack track={track} mirror={person.mirror && !screen} fit={screen ? "contain" : "cover"} label={name} />
      : <div className="absolute inset-0 grid place-items-center"><LeadAvatar name={person.name} className={cn("border-white/10 bg-zinc-700 text-zinc-100", compact ? "size-10 text-sm" : "size-16 text-xl sm:size-20 sm:text-2xl")} /></div>}
    {hand && !screen && <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-amber-400 px-1.5 py-1 text-xs font-medium text-zinc-950"><Hand className="size-3.5" aria-hidden="true" />{!compact && "Hand raised"}<span className={compact ? "sr-only" : "hidden"}>Hand raised</span></span>}
    {onPin && <button type="button" onClick={onPin} aria-label={pinned ? `Unpin ${name}` : `Pin ${name}`} aria-pressed={pinned}
      className={cn("absolute top-2 right-2 grid size-8 place-items-center rounded-md bg-black/60 text-white outline-none transition-opacity hover:bg-black/80 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white [@media(hover:hover)]:opacity-0 group-hover/tile:opacity-100", pinned && "opacity-100!")}>
      {pinned ? <PinOff className="size-4" aria-hidden="true" /> : <Pin className="size-4" aria-hidden="true" />}</button>}
    <div className="absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-md bg-black/60 px-2 py-1 text-xs font-medium text-white">
      {!screen && !person.micOn && <MicOff className="size-3.5 shrink-0 text-red-300" aria-label="Microphone off" />}
      {!screen && person.poor && <WifiOff className="size-3.5 shrink-0 text-amber-300" aria-label="Weak connection" />}
      <span className="truncate">{name}</span>
      {!compact && !screen && person.role === "GUEST" && <span className="shrink-0 text-white/70">Guest</span>}
    </div>
  </div>;
}
