"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatLeadDate } from "@/modules/leads/components/lead-ui";
import { CallAlerts } from "@/modules/push/components/call-alerts";
import { leadRequest } from "@/modules/leads/client";
import { alertPlan, badgeLabel, freshNotifications, NOTIFICATION_POLL_MS } from "../notification-alerts";
import type { InAppNotification } from "../types";

/**
 * The header bell. It checks for notifications every 30 seconds while the tab is
 * visible (and at once when the tab is shown again), keeps the unread count on
 * the badge, and pops up new ones, such as a new lead, as they arrive.
 */
export function NotificationBell({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InAppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const inFlight = useRef(false);

  // Close on Escape or a click/tap outside the bell and its panel.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);

  /** `quiet`: a background check, which shows no spinner and no error. */
  const load = useCallback(async (quiet: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (!quiet) { setLoading(true); setError(""); }
    try {
      const response = await fetch("/api/lead-distribution/notifications?limit=20", { credentials: "same-origin", cache: "no-store" });
      const result = await response.json() as {data?: {notifications?: InAppNotification[]; unread?: number}; error?: {message?: string}};
      if (!response.ok || !result.data) throw new Error(result.error?.message || "Notifications could not be loaded.");
      const notifications = result.data.notifications ?? [];
      setItems(notifications);
      setUnread(result.data.unread ?? notifications.filter(item => !item.readAt).length);

      const plan = alertPlan(freshNotifications(seen.current, notifications));
      seen.current = new Set(notifications.map(item => item.id));
      for (const item of plan.separate) {
        toast(item.title, {
          description: item.body,
          action: item.dealId ? {label: "View", onClick: () => router.push(`/deals/${item.dealId}`)} : item.lead ? {label: "View", onClick: () => router.push(`/leads/${item.lead!.id}`)} : undefined,
        });
      }
      if (plan.summary) toast(`${plan.summary} new notifications`, {description: "Open the bell to see them."});
    } catch (caught) {
      if (!quiet) setError(caught instanceof Error ? caught.message : "Notifications could not be loaded.");
    } finally {
      inFlight.current = false;
      if (!quiet) setLoading(false);
    }
  }, [router]);

  // Check now, then every 30 seconds while the tab is visible, and as soon as it is shown again.
  useEffect(() => {
    const check = () => { if (document.visibilityState === "visible") void load(true); };
    check();
    const timer = window.setInterval(check, NOTIFICATION_POLL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [load]);

  async function markRead(notification: InAppNotification) {
    if (notification.readAt) return;
    try {
      await leadRequest(`/api/lead-distribution/notifications/${notification.id}/read`, "POST", {}, organizationId);
      setItems(current => current.map(item => item.id === notification.id ? {...item, readAt: new Date().toISOString()} : item));
      setUnread(count => Math.max(0, count - 1));
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Notification could not be updated."); }
  }

  async function markAllRead() {
    setMarkingAll(true); setError("");
    try {
      await leadRequest("/api/lead-distribution/notifications/read-all", "POST", {}, organizationId);
      const now = new Date().toISOString();
      setItems(current => current.map(item => item.readAt ? item : {...item, readAt: now}));
      setUnread(0);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Notifications could not be updated."); }
    finally { setMarkingAll(false); }
  }

  const badge = badgeLabel(unread);
  return <div className="relative" ref={root}>
    <Button type="button" variant="ghost" size="icon" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} aria-controls="workspace-notifications"
      data-testid="notification-bell" onClick={() => { setOpen(value => !value); if (!open) void load(false); }}>
      <Bell aria-hidden="true" />
      {badge && <span data-testid="notification-count" className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-4 text-white ring-2 ring-card">{badge}</span>}
    </Button>
    {open && <section id="workspace-notifications" aria-label="Notifications" className="fixed inset-x-2 top-16 z-50 rounded-xl border bg-popover p-3 text-popover-foreground shadow-xl md:absolute md:inset-x-auto md:right-0 md:top-12 md:w-88">
      <div className="flex items-center justify-between gap-2 border-b pb-2">
        <h2 className="text-sm font-semibold">Notifications{unread > 0 && <span className="ml-1.5 font-normal text-muted-foreground">({unread} unread)</span>}</h2>
        <div className="flex items-center gap-1">
          {unread > 0 && <Button type="button" variant="ghost" size="sm" disabled={markingAll} onClick={() => void markAllRead()}>
            {markingAll ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <CheckCheck className="size-3.5" aria-hidden="true" />}Mark all as read</Button>}
          <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={() => void load(false)}>{loading ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : "Refresh"}</Button>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-destructive">{error}</p>}
      {loading && items.length === 0 ? <p role="status" className="py-5 text-center text-sm text-muted-foreground">Loading notifications…</p> : items.length === 0 ? <p className="py-5 text-center text-sm text-muted-foreground">You’re all caught up.</p> : <ul className="max-h-[min(20rem,60dvh)] divide-y overflow-y-auto">{items.map(item => {
        const content = <span className="block min-w-0"><span className="flex items-center gap-2 text-sm font-medium"><span className={`size-1.5 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-primary"}`} aria-hidden="true" />{item.title}</span><span className="mt-1 line-clamp-2 pl-3.5 text-xs leading-5 text-muted-foreground">{item.body}</span><time className="mt-1 block pl-3.5 text-[10px] text-muted-foreground" dateTime={item.createdAt}>{formatLeadDate(item.createdAt, true)}</time></span>;
        // A test call has no lead: its notification opens the AI follow-up calls settings, where the result is shown.
        const href = item.dealId ? `/deals/${item.dealId}` : item.lead ? `/leads/${item.lead.id}${item.type === "VIEWING" ? "#lead-viewings" : ""}` : item.type === "VIEWING" ? "/calendar?view=day" : item.type === "AI_CALL" ? "/communications/settings?section=ai-calls" : item.type === "VIDEO_CALL" ? "/video" : null;
        return <li key={item.id} className="py-1">{href ? <Link href={href} onClick={() => { void markRead(item); setOpen(false); }} className="block rounded-lg p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{content}</Link> : <button type="button" onClick={() => void markRead(item)} className="w-full rounded-lg p-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{content}</button>}</li>;
      })}</ul>}
      <CallAlerts organizationId={organizationId} compact />
    </section>}
  </div>;
}
