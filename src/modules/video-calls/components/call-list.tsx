"use client";

import Link from "next/link";
import { UsersRound, UserRound, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDubaiShort } from "@/modules/leads/format-date";
import type { VideoCallListItem } from "../server/service";

export function VideoStatus({status}: {status: VideoCallListItem["status"]}) {
  if (status === "LIVE") return <Badge className="gap-1.5 bg-emerald-600 text-white"><span className="size-1.5 rounded-full bg-current" aria-hidden="true" />Live</Badge>;
  return <Badge variant="outline">{status === "SCHEDULED" ? "Scheduled" : status === "ENDED" ? "Ended" : "Cancelled"}</Badge>;
}

export function peopleLine(call: Pick<VideoCallListItem, "people" | "guests" | "host">) {
  const names = [call.host, ...call.people.map(person => person.name), ...call.guests];
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");
}

/** One call in any list. The whole row opens it. */
export function CallRow({call}: {call: VideoCallListItem}) {
  const live = call.status === "LIVE", Icon = call.kind === "TEAM" ? UsersRound : UserRound;
  const length = call.status === "ENDED" ? `${call.minutes} min` : call.status === "SCHEDULED" ? `${call.durationMinutes} min planned` : "";
  return <li><Link href={`/video/${call.id}`} data-testid="video-row" className="flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted">
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", live ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground")} aria-hidden="true">{live ? <Video className="size-4" /> : <Icon className="size-4" />}</span>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{call.title}</span><span className="block truncate text-xs text-muted-foreground tabular-nums sm:hidden">{formatDubaiShort(call.startsAt)}{length && ` · ${length}`}</span><span className="block truncate text-xs text-muted-foreground">{call.kind === "TEAM" ? "Team" : "Client"} · {peopleLine(call)}</span></span>
    <span className="hidden shrink-0 text-right text-xs text-muted-foreground tabular-nums sm:block"><span className="block">{formatDubaiShort(call.startsAt)}</span><span className="block">{length}</span></span>
    {live ? <span className={buttonVariants({size: "sm"})}>Join</span> : call.status !== "ENDED" && <VideoStatus status={call.status} />}
  </Link></li>;
}
