"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatLeadDate } from "@/modules/leads/components/lead-ui";
import type { AppState, IntegrationApp } from "../model";
import { AppLogo } from "./app-logo";

const STATE: Record<AppState, { label: string; tone: string; dot: string }> = {
  CONNECTED: { label: "Connected", tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", dot: "bg-emerald-500" },
  ATTENTION: { label: "Needs attention", tone: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300", dot: "bg-amber-500" },
  NOT_CONNECTED: { label: "Not connected", tone: "border-border bg-muted/50 text-muted-foreground", dot: "bg-muted-foreground/50" },
  PLANNED: { label: "Planned", tone: "border-border bg-transparent text-muted-foreground", dot: "bg-transparent ring-1 ring-muted-foreground/60" },
};

export function StatePill({ state, label }: { state: AppState; label?: string }) {
  const view = STATE[state];
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", view.tone)}>
    <span className={cn("size-1.5 rounded-full", view.dot)} aria-hidden="true" />{label ?? view.label}
  </span>;
}

/** One app: its logo, what it does, what the records say, and the button that opens it. */
function AppCard({ app, onZapier }: { app: IntegrationApp; onZapier: () => void }) {
  const facts = [app.summary, app.lastActivityAt && `last activity ${formatLeadDate(app.lastActivityAt, true)}`].filter(Boolean).join(", ");
  const action = app.state === "NOT_CONNECTED" ? "Set up" : "Manage";
  const variant = app.state === "NOT_CONNECTED" ? "default" : "outline";
  return <li className="flex flex-col rounded-xl border bg-card p-4" data-testid={`integration-${app.id}`}>
    <div className="flex items-start justify-between gap-3"><AppLogo id={app.id} /><StatePill state={app.state} /></div>
    <h3 className="mt-3 text-sm font-semibold">{app.name}</h3>
    <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{app.description}</p>
    {app.note && <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{app.note}</p>}
    <div className="mt-auto flex min-h-8 items-end justify-between gap-3 pt-4">
      <p className="min-w-0 text-xs leading-4 break-words text-muted-foreground">{facts && facts[0].toUpperCase() + facts.slice(1)}</p>
      {app.id === "zapier" ? <Button variant={variant} size="sm" onClick={onZapier} data-testid="zapier-setup">{action}</Button>
        : app.href && <Button variant={variant} size="sm" nativeButton={false} render={<Link href={app.href} aria-label={`${action} ${app.name}`} />}>{action}</Button>}
    </div>
  </li>;
}

/** The apps in three groups. A planned app has no button. */
export function AppsList({ apps, onZapier }: { apps: IntegrationApp[]; onZapier: () => void }) {
  const groups = [
    { id: "connected", title: "Connected", apps: apps.filter(app => app.state === "CONNECTED" || app.state === "ATTENTION"), empty: "Nothing is connected yet. Choose an app below to start." },
    { id: "available", title: "Available", apps: apps.filter(app => app.state === "NOT_CONNECTED"), empty: "" },
    { id: "planned", title: "Planned", apps: apps.filter(app => app.state === "PLANNED"), empty: "" },
  ];
  return <div className="space-y-7">{groups.filter(group => group.apps.length || group.empty).map(group => <section key={group.id} aria-labelledby={`apps-${group.id}`} data-testid={`apps-${group.id}`}>
    <h2 id={`apps-${group.id}`} className="mb-3 text-sm font-semibold">{group.title}{group.apps.length > 0 && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{group.apps.length}</span>}</h2>
    {group.apps.length ? <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{group.apps.map(app => <AppCard key={app.id} app={app} onZapier={onZapier} />)}</ul>
      : <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{group.empty}</p>}
  </section>)}</div>;
}
