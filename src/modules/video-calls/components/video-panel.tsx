"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarPlus, RefreshCw, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { communicationsGet, errorMessage } from "@/modules/communications/client";
import type { SubjectVideoCallsView } from "../server/service";
import { CallRow } from "./call-list";
import { useVideoCall } from "./call-provider";
import { NewCallDialog, type CallSubject } from "./new-call-dialog";

/** Video calls with one lead or contact, on their page. */
export function VideoCallPanel({subject, organizationId, canStart = true}: {subject: CallSubject; organizationId: string; canStart?: boolean}) {
  const {finished} = useVideoCall();
  const [view, setView] = useState<SubjectVideoCallsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = `${subject.kind === "LEAD" ? "leadId" : "contactId"}=${subject.id}`;
  const load = useCallback(() => communicationsGet<SubjectVideoCallsView>(`/api/video/subject?${query}`, "Video calls could not be loaded.")
    .then(result => { setView(result); setError(null); }, problem => setError(errorMessage(problem, "Video calls could not be loaded."))), [query]);
  useEffect(() => { void load(); }, [load, finished]);
  const ready = view?.configured === true && canStart;
  return <Card id="video-calls" className="gap-4 py-5 shadow-xs ring-border"><CardHeader className="px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="space-y-1"><CardTitle role="heading" aria-level={2}>Video calls</CardTitle><CardDescription>{view && !view.configured ? "Video calls are not set up for your company yet." : "Meet in the browser. The client joins from a link, without an account."}</CardDescription></div>
    <div className="flex flex-wrap gap-2"><NewCallDialog organizationId={organizationId} me={view?.me ?? ""} subject={subject} when="LATER" trigger={<Button size="sm" variant="outline" disabled={!ready}><CalendarPlus aria-hidden="true" />Schedule</Button>} />
      <NewCallDialog organizationId={organizationId} me={view?.me ?? ""} subject={subject} trigger={<Button size="sm" disabled={!ready}><Video aria-hidden="true" />Video call</Button>} /></div></div></CardHeader>
    <CardContent className="px-5">{error ? <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div>
      : !view ? <p role="status" className="text-sm text-muted-foreground">Loading video calls…</p>
      : view.calls.length ? <ul className="divide-y overflow-hidden rounded-md border" aria-label="Video calls">{view.calls.map(call => <CallRow key={call.id} call={call} />)}</ul>
      : <p className="text-sm text-muted-foreground">No video calls yet.</p>}</CardContent></Card>;
}
