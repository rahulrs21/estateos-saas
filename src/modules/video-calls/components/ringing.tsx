"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Mic, PhoneOff, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { communicationsGet, communicationsSend } from "@/modules/communications/client";
import { LeadAvatar } from "@/modules/leads/components/lead-ui";
import type { RingingCall } from "../server/service";
import { useVideoCall } from "./call-provider";
import { savedDevices } from "./media";
import { keepChecking, soundReady, startRinging, unlockOnGesture } from "./ringtone";

/** In a background tab every second check is skipped. */
const CHECK_MS = 5_000;
const VIBRATION = [500, 250, 500, 1750], VIBRATION_MS = VIBRATION.reduce((sum, value) => sum + value, 0);

/** A colleague is calling. It rings in the background too, and stops by itself after a minute. */
export function IncomingVideoCall({organizationId}: {organizationId: string}) {
  const router = useRouter();
  const {activeId, joining, join} = useVideoCall();
  const [calls, setCalls] = useState<RingingCall[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [silent, setSilent] = useState<string | null>(null);
  const otherTabs = useRef<BroadcastChannel | null>(null);
  useEffect(() => unlockOnGesture(), []);
  useEffect(() => {
    let active = true, turn = 0;
    const load = () => { communicationsGet<RingingCall[]>("/api/video/ringing").then(list => { if (active) setCalls(list); }, () => undefined); };
    const shown = () => { if (document.visibilityState === "visible") load(); };
    load();
    const stop = keepChecking(() => { if (document.visibilityState === "visible" || ++turn % 2 === 0) load(); }, CHECK_MS);
    document.addEventListener("visibilitychange", shown);
    // The push worker (public/push-sw.js) says that a call rings, or which page a tapped notification opens.
    const fromWorker = (event: MessageEvent<{type?: string; path?: string} | null>) => {
      if (event.data?.type === "estateos-call-ringing") { load(); event.ports[0]?.postMessage({visible: document.visibilityState === "visible", sound: soundReady()}); }
      if (event.data?.type === "estateos-open" && /^\/video(\/[0-9a-f-]{36})?$/i.test(event.data.path ?? "")) router.push(event.data.path!);
    };
    navigator.serviceWorker?.addEventListener("message", fromWorker);
    navigator.serviceWorker?.startMessages();
    return () => { active = false; stop(); document.removeEventListener("visibilitychange", shown); navigator.serviceWorker?.removeEventListener("message", fromWorker); };
  }, [router]);
  // Answering or declining in one tab stops the ring in the others.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("estateos-video-ring");
    channel.onmessage = (event: MessageEvent<unknown>) => { const key = event.data; if (typeof key === "string") setDismissed(list => [...list, key]); };
    otherTabs.current = channel;
    return () => { otherTabs.current = null; channel.close(); };
  }, []);
  const call = calls.find(item => item.id !== activeId && !dismissed.includes(`${item.id}:${item.ringUntil}`));
  const ringKey = call ? `${call.id}:${call.ringUntil}` : null, until = call?.ringUntil, from = call?.from, inCall = activeId !== null;
  useEffect(() => {
    if (!ringKey || !until) return;
    const stopSound = startRinging({quiet: inCall, onBlocked: blocked => setSilent(blocked ? ringKey : null)});
    const buzz = () => { try { navigator.vibrate?.(VIBRATION); } catch { /* not on this device */ } };
    buzz();
    const vibration = setInterval(buzz, VIBRATION_MS);
    const over = setTimeout(() => setDismissed(list => [...list, ringKey]), Math.max(0, Date.parse(until) - Date.now()));
    return () => { stopSound(); clearInterval(vibration); clearTimeout(over); try { navigator.vibrate?.(0); } catch { /* not on this device */ } };
  }, [ringKey, until, inCall]);
  // The tab says who is calling, for someone working in another one.
  useEffect(() => {
    if (!ringKey || !from) return;
    const before = document.title, title = `${from} is calling…`;
    document.title = title;
    return () => { if (document.title === title) document.title = before; };
  }, [ringKey, from]);
  if (!call || !ringKey) return null;
  const dismiss = () => { setDismissed(list => [...list, ringKey]); otherTabs.current?.postMessage(ringKey); };
  const answer = async (video: boolean) => { if (await join(call.id, organizationId, {audio: true, video, ...savedDevices()})) router.push(`/video/${call.id}`); dismiss(); };
  const decline = () => { dismiss(); communicationsSend(`/api/video/calls/${call.id}/decline`, organizationId, "POST").catch(() => undefined); };
  const busy = joining === call.id;
  return <section role="alertdialog" aria-label={`${call.from} is calling`} data-testid="incoming-call" className="fixed inset-x-3 top-3 z-50 space-y-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl sm:right-5 sm:left-auto sm:w-88">
    <div className="flex items-center gap-3"><LeadAvatar name={call.from} className="size-11 text-sm" /><div className="min-w-0"><p className="truncate font-semibold">{call.from}</p><p className="truncate text-sm text-muted-foreground">{call.kind === "TEAM" ? "Video call" : "Client video call"}: {call.title}</p></div></div>
    {silent === ringKey && <p className="text-xs text-muted-foreground">Your browser is keeping this page silent. Tap or click anywhere to hear the ring.</p>}
    {activeId && <p className="text-xs text-muted-foreground">Answering leaves the call you are in.</p>}
    <div className="flex gap-2"><Button size="lg" className="flex-1" disabled={busy} onClick={() => void answer(true)}><Video aria-hidden="true" />Answer</Button>
      <Button size="lg" variant="outline" disabled={busy} onClick={() => void answer(false)}><Mic aria-hidden="true" />Audio only</Button>
      <Button size="icon-lg" variant="destructive" aria-label="Decline" title="Decline" disabled={busy} onClick={decline}><PhoneOff aria-hidden="true" /></Button></div>
  </section>;
}
