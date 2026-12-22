"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, RefreshCw, Settings2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { communicationsGet, errorMessage } from "@/modules/communications/client";
import type { VideoCallsView } from "../server/service";
import { CallRow } from "./call-list";
import { useVideoCall } from "./call-provider";
import { NewCallDialog } from "./new-call-dialog";

const REFRESH_MS = 20_000;

function Section({title, count, children}: {title: string; count?: number; children: ReactNode}) {
  return <section className="overflow-hidden rounded-xl border bg-card shadow-xs"><h2 className="border-b px-4 py-3 text-sm font-semibold">{title}{count !== undefined && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{count}</span>}</h2>{children}</section>;
}

/** Shown when LiveKit is not connected: what is missing, without pretending calls work. */
export function VideoNotConfigured({canConfigure}: {canConfigure: boolean}) {
  return <div role="status" className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm"><Settings2 className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
    <div><p className="font-medium">Video calls are not set up yet</p><p className="mt-0.5 text-muted-foreground">{canConfigure ? "Whoever manages your EstateOS installation needs to connect the video service (LiveKit). The steps are in docs/VIDEO_CALLS.md." : "Ask your administrator to connect the video service."}</p></div></div>;
}

export function VideoHome({organizationId, canConfigure}: {organizationId: string; canConfigure: boolean}) {
  const {finished} = useVideoCall();
  const [page, setPage] = useState(1);
  const [view, setView] = useState<VideoCallsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => communicationsGet<VideoCallsView>(`/api/video/calls?page=${page}`, "Video calls could not be loaded.")
    .then(result => { setView(result); setError(null); }, problem => setError(errorMessage(problem, "Video calls could not be loaded."))), [page]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void load(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, finished]);
  const ready = view?.configured === true;
  return <div className="space-y-5">
    <PageHeader eyebrow="Operations" title="Video calls" description="Meet your team and clients in the browser. Times are in Dubai.">
      <NewCallDialog organizationId={organizationId} me={view?.me ?? ""} when="LATER" kind="CLIENT" trigger={<Button size="lg" variant="outline" disabled={!ready}><CalendarPlus aria-hidden="true" />Schedule</Button>} />
      <NewCallDialog organizationId={organizationId} me={view?.me ?? ""} trigger={<Button size="lg" disabled={!ready}><Video aria-hidden="true" />Start a call</Button>} />
    </PageHeader>
    {view && !view.configured && <VideoNotConfigured canConfigure={canConfigure} />}
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive"><span>{error}</span><Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div>}
    {!view ? !error && <div role="status" aria-label="Loading video calls" className="space-y-5"><Skeleton className="h-40 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div> : <>
      {view.live.length > 0 && <Section title="Happening now" count={view.live.length}><ul className="divide-y">{view.live.map(call => <CallRow key={call.id} call={call} />)}</ul></Section>}
      <Section title="Upcoming" count={view.upcoming.length}>{view.upcoming.length ? <ul className="divide-y">{view.upcoming.map(call => <CallRow key={call.id} call={call} />)}</ul> : <p className="px-4 py-6 text-sm text-muted-foreground">Nothing scheduled.</p>}</Section>
      <Section title="Past calls">{view.past.length ? <ul className="divide-y">{view.past.map(call => <CallRow key={call.id} call={call} />)}</ul>
        : <EmptyState icon={Video} title={page > 1 ? "No more calls" : "No calls yet"} description={page > 1 ? "Go back to see newer calls." : "Calls you host or are invited to appear here afterwards, with who joined and the notes."} />}
        {(page > 1 || view.hasMore) && <div className="flex items-center justify-between border-t px-4 py-2.5"><Button size="sm" variant="ghost" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft aria-hidden="true" />Newer</Button><span className="text-xs text-muted-foreground tabular-nums">Page {page}</span><Button size="sm" variant="ghost" disabled={!view.hasMore} onClick={() => setPage(page + 1)}>Older<ChevronRight aria-hidden="true" /></Button></div>}
      </Section>
    </>}
  </div>;
}
