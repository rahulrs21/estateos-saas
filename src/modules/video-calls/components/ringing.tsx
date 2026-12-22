"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Mic, PhoneOff, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { communicationsGet, communicationsSend } from "@/modules/communications/client";
import { LeadAvatar } from "@/modules/leads/components/lead-ui";
import type { RingingCall } from "../server/service";
import { useVideoCall } from "./call-provider";
import { playTone, RING_TONE, savedDevices } from "./media";

const POLL_MS = 10_000;

/** A colleague is calling. Checked while the tab is visible; the ring stops by itself after a minute. */
export function IncomingVideoCall({organizationId}: {organizationId: string}) {
  const router = useRouter();
  const {activeId, joining, join} = useVideoCall();
  const [calls, setCalls] = useState<RingingCall[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    const check = () => { if (document.visibilityState === "visible") communicationsGet<RingingCall[]>("/api/video/ringing").then(list => { if (active) setCalls(list); }, () => undefined); };
    check();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, []);
  const call = calls.find(item => item.id !== activeId && !dismissed.includes(`${item.id}:${item.ringUntil}`));
  const ringKey = call ? `${call.id}:${call.ringUntil}` : null, until = call?.ringUntil;
  useEffect(() => {
    if (!ringKey || !until) return;
    playTone(RING_TONE);
    const tone = setInterval(() => playTone(RING_TONE), 4000);
    const over = setTimeout(() => setDismissed(list => [...list, ringKey]), Math.max(0, Date.parse(until) - Date.now()));
    return () => { clearInterval(tone); clearTimeout(over); };
  }, [ringKey, until]);
  if (!call || !ringKey) return null;
  const answer = async (video: boolean) => { if (await join(call.id, organizationId, {audio: true, video, ...savedDevices()})) router.push(`/video/${call.id}`); setDismissed(list => [...list, ringKey]); };
  const decline = () => { setDismissed(list => [...list, ringKey]); communicationsSend(`/api/video/calls/${call.id}/decline`, organizationId, "POST").catch(() => undefined); };
  const busy = joining === call.id;
  return <section role="alertdialog" aria-label={`${call.from} is calling`} data-testid="incoming-call" className="fixed inset-x-3 top-3 z-50 space-y-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl sm:right-5 sm:left-auto sm:w-88">
    <div className="flex items-center gap-3"><LeadAvatar name={call.from} className="size-11 text-sm" /><div className="min-w-0"><p className="truncate font-semibold">{call.from}</p><p className="truncate text-sm text-muted-foreground">{call.kind === "TEAM" ? "Video call" : "Client video call"}: {call.title}</p></div></div>
    {activeId && <p className="text-xs text-muted-foreground">Answering leaves the call you are in.</p>}
    <div className="flex gap-2"><Button size="lg" className="flex-1" disabled={busy} onClick={() => void answer(true)}><Video aria-hidden="true" />Answer</Button>
      <Button size="lg" variant="outline" disabled={busy} onClick={() => void answer(false)}><Mic aria-hidden="true" />Audio only</Button>
      <Button size="icon-lg" variant="destructive" aria-label="Decline" title="Decline" disabled={busy} onClick={decline}><PhoneOff aria-hidden="true" /></Button></div>
  </section>;
}
