"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarClock, CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LeadField, LeadFormMessage } from "@/modules/leads/components/lead-ui";
import { formatLeadDate } from "@/modules/leads/format-date";
import type { GuestState, PublicVideoCall } from "../server/public";
import { DeviceSetup } from "./device-setup";
import type { MediaChoice } from "./media";
import type { LeaveReason } from "./use-room";

const CallStage = dynamic(() => import("./call-stage").then(module => module.CallStage), {ssr: false});
const POLL_MS = 3000;

type Pass = {guestId: string; token: string};
type Phase = {step: "form"} | {step: "waiting"; pass: Pass; callStatus: GuestState["callStatus"] | null; admitted: boolean} | {step: "call"; pass: Pass; connection: {url: string; token: string}; joinedAt: string} | {step: "over"; reason: "left" | "ended" | "denied" | "removed" | "lost" | "invalid"; pass: Pass | null};

class GuestError extends Error { constructor(message: string, public readonly status: number) { super(message); } }
async function guestRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {credentials: "omit", cache: "no-store", ...init});
  const body = await response.json().catch(() => ({})) as {data?: T; error?: {message?: string}};
  if (!response.ok || body.data === undefined) throw new GuestError(body.error?.message ?? "Something went wrong. Try again.", response.status);
  return body.data;
}

const over = {
  left: {title: "You left the call", text: "You can join again while the call is still open."},
  ended: {title: "The call has ended", text: "Thank you for joining. You can close this page."},
  denied: {title: "You were not let in", text: "Contact your agent if you think this is a mistake."},
  removed: {title: "You were removed from the call", text: "Contact your agent if you think this is a mistake."},
  lost: {title: "The connection was lost", text: "Check your internet connection and join again."},
  invalid: {title: "This link is no longer valid", text: "Ask your agent for a new link."},
} as const;

function Shell({company, children}: {company: string; children: ReactNode}) {
  return <main className="flex min-h-dvh flex-col items-center bg-muted/40 px-4 py-8 text-foreground sm:justify-center"><div className="w-full max-w-lg space-y-5"><p className="text-center text-sm font-semibold">{company}</p><div className="rounded-2xl border bg-card p-5 shadow-xs sm:p-6">{children}</div><p className="text-center text-xs text-muted-foreground">Video call by EstateOS</p></div></main>;
}

/** A client joins with the link alone: name, camera check, waiting room, call. */
export function GuestCall({callKey, call}: {callKey: string; call: PublicVideoCall}) {
  const base = `/api/public/video-calls/${encodeURIComponent(callKey)}`;
  const [phase, setPhase] = useState<Phase>(() => call.status === "ENDED" || call.status === "CANCELLED" ? {step: "over", reason: "ended", pass: null} : {step: "form"});
  // Read when joining, so a name typed on a slow connection before the page is ready is not lost.
  const nameField = useRef<HTMLInputElement>(null);
  const [media, setMedia] = useState<MediaChoice>({audio: true, video: true});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);

  async function knock(choice: MediaChoice) {
    const name = nameField.current?.value ?? "";
    if (name.trim().length < 2) { setError("Enter your name so the host knows who you are."); return; }
    setMedia(choice); setBusy(true); setError("");
    try {
      const pass = await guestRequest<Pass>(`${base}/guests`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({name})});
      setPhase({step: "waiting", pass, callStatus: null, admitted: false});
    } catch (problem) {
      if (problem instanceof GuestError && problem.status === 404) setPhase({step: "over", reason: "invalid", pass: null});
      else setError(problem instanceof Error ? problem.message : "You could not join. Try again.");
    } finally { setBusy(false); }
  }

  const waitingPass = phase.step === "waiting" ? phase.pass : null;
  useEffect(() => {
    if (!waitingPass) return;
    let active = true, timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const state = await guestRequest<GuestState>(`${base}/guests/${waitingPass.guestId}`, {headers: {"X-Guest-Token": waitingPass.token}});
        if (!active) return;
        setOffline(false);
        if (state.connection) { setPhase({step: "call", pass: waitingPass, connection: state.connection, joinedAt: new Date().toISOString()}); return; }
        if (state.callStatus === "ENDED" || state.callStatus === "CANCELLED") { setPhase({step: "over", reason: "ended", pass: null}); return; }
        if (state.status === "DENIED" || state.status === "REMOVED") { setPhase({step: "over", reason: state.status === "DENIED" ? "denied" : "removed", pass: null}); return; }
        setPhase({step: "waiting", pass: waitingPass, callStatus: state.callStatus, admitted: state.status === "ADMITTED"});
      } catch (problem) {
        if (!active) return;
        if (problem instanceof GuestError && problem.status === 404) { setPhase({step: "over", reason: "invalid", pass: null}); return; }
        setOffline(true);
      }
      timer = setTimeout(() => void check(), POLL_MS);
    };
    void check();
    return () => { active = false; clearTimeout(timer); };
  }, [base, waitingPass]);

  const pass = phase.step === "call" ? phase.pass : null;
  const leave = useCallback((reason: LeaveReason) => setPhase({step: "over", reason: reason === "failed" || reason === "elsewhere" ? "lost" : reason, pass: reason === "ended" || reason === "removed" ? null : pass}), [pass]);

  if (phase.step === "call") return <CallStage key={phase.joinedAt} title={call.title} subtitle={call.company} startedAt={phase.joinedAt} connection={phase.connection} media={media} onLeave={leave} />;
  if (phase.step === "over") {
    const again = phase.pass, good = phase.reason === "left" || phase.reason === "ended";
    return <Shell company={call.company}><div role="status" className="space-y-4 py-4 text-center">{good ? <CircleCheck className="mx-auto size-9 text-primary" aria-hidden="true" /> : <CircleAlert className="mx-auto size-9 text-muted-foreground" aria-hidden="true" />}
      <div className="space-y-1.5"><h1 className="text-lg font-semibold">{over[phase.reason].title}</h1><p className="text-sm text-muted-foreground">{over[phase.reason].text}</p></div>
      {again && <Button size="lg" onClick={() => setPhase({step: "waiting", pass: again, callStatus: null, admitted: true})}>Join again</Button>}</div></Shell>;
  }
  if (phase.step === "waiting") {
    const notStarted = phase.callStatus === "SCHEDULED";
    return <Shell company={call.company}><div role="status" className="space-y-4 py-6 text-center"><Loader2 className="mx-auto size-7 animate-spin text-primary" aria-hidden="true" />
      <div className="space-y-1.5"><h1 className="text-lg font-semibold">{notStarted ? "The call has not started yet" : phase.admitted ? "Joining the call…" : `${call.host} will let you in soon`}</h1>
        <p className="text-sm text-muted-foreground">{notStarted ? `${call.scheduled ? `Planned for ${formatLeadDate(call.startsAt, true)} (Dubai time). ` : ""}Keep this page open; you join when ${call.host} starts it.` : "Keep this page open."}</p>
        {offline && <p className="text-sm text-destructive">You seem to be offline. Trying again…</p>}</div></div></Shell>;
  }
  return <Shell company={call.company}><div className="space-y-5"><div className="space-y-1"><h1 className="text-xl font-semibold tracking-tight wrap-anywhere">{call.title}</h1><p className="text-sm text-muted-foreground">With {call.host}</p>
    {call.scheduled && <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><CalendarClock className="size-4" aria-hidden="true" />{formatLeadDate(call.startsAt, true)} (Dubai time), {call.durationMinutes} min</p>}</div>
    <DeviceSetup joinLabel={call.waitingRoom ? "Ask to join" : "Join the call"} busy={busy} onJoin={choice => void knock(choice)}>
      <LeadField id="guest-name" label="Your name"><Input id="guest-name" ref={nameField} maxLength={60} autoComplete="name" className="h-11 text-base sm:text-sm" /></LeadField>
      <LeadFormMessage message={error} /></DeviceSetup></div></Shell>;
}
