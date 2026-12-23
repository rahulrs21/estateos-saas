"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/modules/communications/client";
import { alertState, syncAlerts, testAlerts, turnOffAlerts, turnOnAlerts, watchAlertState, type AlertState } from "../client";

const useAlertState = () => useSyncExternalStore<AlertState>(watchAlertState, alertState, () => "loading");

/** Keeps this browser registered while someone is signed in. Shows nothing. */
export function CallAlertSync({organizationId}: {organizationId: string}) {
  useEffect(() => { void syncAlerts(organizationId); }, [organizationId]);
  return null;
}

const TEXT: Record<Exclude<AlertState, "loading">, {title: string; text: string}> = {
  off: {title: "Get video calls when EstateOS is closed", text: "This device alerts you even when it is locked or showing another app."},
  on: {title: "Call alerts are on for this device", text: "You are alerted when EstateOS is closed or the device is locked."},
  blocked: {title: "Notifications are blocked for EstateOS", text: "Allow them in your browser's settings for this site, then reload the page."},
  install: {title: "Get video calls on a locked iPhone or iPad", text: "In Safari, tap Share, then Add to Home Screen. Open EstateOS from the new icon, sign in, and turn on call alerts here."},
  unsupported: {title: "Call alerts are not available here", text: "This browser cannot receive notifications. Use Chrome, Edge, Firefox or Safari, and not a private window."},
};

/** The switch for this device. `compact` is the version inside the notification bell, shown only while there is something to do. */
export function CallAlerts({organizationId, compact = false}: {organizationId: string; compact?: boolean}) {
  const state = useAlertState();
  const [busy, setBusy] = useState<"switch" | "test" | null>(null);
  if (state === "loading" || (compact && state !== "off" && state !== "install")) return null;
  async function run(kind: "switch" | "test", work: () => Promise<unknown>, fallback: string) {
    setBusy(kind);
    try { await work(); } catch (error) { toast.error(errorMessage(error, fallback)); } finally { setBusy(null); }
  }
  const {title, text} = TEXT[state];
  return <section aria-label="Call alerts" data-testid="call-alerts" data-state={state} className={cn("flex flex-wrap items-center gap-3 text-sm", compact ? "mt-2 border-t pt-3" : "rounded-xl border bg-card px-4 py-3 shadow-xs")}>
    <BellRing className={cn("size-4 shrink-0", state === "on" ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
    <div className="min-w-0 flex-1 basis-48"><p className="font-medium">{title}</p><p className="text-xs leading-5 text-muted-foreground">{text}</p></div>
    {state === "off" && <Button size={compact ? "sm" : "default"} disabled={busy !== null} onClick={() => void run("switch", async () => { if (await turnOnAlerts(organizationId)) toast.success("Call alerts are on for this device."); }, "Call alerts could not be turned on.")}>{busy === "switch" && <Loader2 className="animate-spin" aria-hidden="true" />}Turn on</Button>}
    {state === "on" && <div className="flex gap-2">
      <Button variant="outline" disabled={busy !== null} onClick={() => void run("test", async () => { await testAlerts(organizationId); toast.success("Test sent. It should appear in a few seconds."); }, "The test could not be sent.")}>{busy === "test" && <Loader2 className="animate-spin" aria-hidden="true" />}Send a test</Button>
      <Button variant="ghost" disabled={busy !== null} onClick={() => void run("switch", () => turnOffAlerts(organizationId), "Call alerts could not be turned off.")}>{busy === "switch" && <Loader2 className="animate-spin" aria-hidden="true" />}Turn off</Button></div>}
  </section>;
}
