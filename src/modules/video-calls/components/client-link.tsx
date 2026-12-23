"use client";

import { useState } from "react";
import { Copy, Link2, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { communicationsSend, errorMessage } from "@/modules/communications/client";
import type { VideoCallView } from "../server/service";

export async function copyText(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); toast.success(done); } catch { toast.error("Your browser did not allow copying. Select the text and copy it."); }
}

/** The link a client joins with. EstateOS sends nothing: staff share it themselves. */
export function ClientLink({call, organizationId, onChange}: {call: VideoCallView; organizationId: string; onChange: (call: VideoCallView) => void}) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  async function change(input: {guestAccess: boolean; waitingRoom: boolean; replace?: boolean}, done: string) {
    setBusy(true);
    try { onChange(await communicationsSend<VideoCallView>(`/api/video/calls/${call.id}/link`, organizationId, "POST", input, "The link could not be changed.")); setConfirming(false); toast.success(done); }
    catch (error) { toast.error(errorMessage(error, "The link could not be changed.")); } finally { setBusy(false); }
  }
  return <div className="space-y-3 text-sm">
    {call.link && call.inviteText ? <>
      <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2"><Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 flex-1 truncate text-xs" data-testid="client-link">{call.link}</span></div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void copyText(call.link!, "Link copied.")}><Copy aria-hidden="true" />Copy link</Button>
        <Button size="sm" variant="outline" onClick={() => void copyText(call.inviteText!, "Invitation copied.")}><Copy aria-hidden="true" />Copy invitation</Button>
        <a className={buttonVariants({size: "sm", variant: "outline"})} href={`https://wa.me/?text=${encodeURIComponent(call.inviteText)}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Anyone with this link can ask to join, with no app or account.</p>
    </> : <p className="text-muted-foreground">Guests cannot join this call with a link.</p>}
    {call.canManage && <div className="space-y-3 border-t pt-3">
      <label className="flex items-center justify-between gap-3"><span>Allow guests with the link</span><Switch aria-label="Allow guests with the link" checked={call.guestAccess} disabled={busy} onCheckedChange={guestAccess => void change({guestAccess, waitingRoom: call.waitingRoom}, guestAccess ? "Guests can use the link." : "The link is switched off.")} /></label>
      <label className="flex items-center justify-between gap-3"><span>Guests wait until you let them in</span><Switch aria-label="Guests wait until you let them in" checked={call.waitingRoom} disabled={busy || !call.guestAccess} onCheckedChange={waitingRoom => void change({guestAccess: call.guestAccess, waitingRoom}, waitingRoom ? "Guests now wait to be let in." : "Guests now join straight away.")} /></label>
      {call.guestAccess && (confirming ? <div className="flex flex-wrap items-center gap-2"><p className="w-full text-xs text-muted-foreground">The current link stops working for everyone who has it. People already in the call stay.</p>
        <Button size="sm" variant="destructive" disabled={busy} onClick={() => void change({guestAccess: true, waitingRoom: call.waitingRoom, replace: true}, "New link ready.")}>Replace link</Button><Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep it</Button></div>
        : <Button size="sm" variant="ghost" className="-ml-2.5 text-muted-foreground" onClick={() => setConfirming(true)}><RefreshCw aria-hidden="true" />Replace the link</Button>)}
    </div>}
  </div>;
}
