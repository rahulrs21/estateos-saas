"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, KeyRound, Mail, Megaphone, MessageCircle, Phone, Building2, BarChart3, Workflow, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatLeadDate } from "@/modules/leads/components/lead-ui";
import type { AppState, IntegrationApp } from "../model";

const ICONS: Record<string, LucideIcon> = {
  zapier: Workflow, whatsapp: MessageCircle, email: Mail, "meta-lead-ads": Megaphone, "ad-accounts": BarChart3, phone: Phone, portals: Building2, mailchimp: Mail, gupshup: MessageCircle,
};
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

interface Zapier { open: boolean; onToggle: () => void; panel: ReactNode }

function AppRow({ app, zapier }: { app: IntegrationApp; zapier: Zapier }) {
  const Icon = ICONS[app.id] ?? KeyRound;
  const facts = [app.summary, app.lastActivityAt && `last activity ${formatLeadDate(app.lastActivityAt, true)}`].filter(Boolean).join(", ");
  const action = app.state === "NOT_CONNECTED" ? "Set up" : "Manage";
  return <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3" data-testid={`integration-${app.id}`}>
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground"><Icon className="size-4" aria-hidden="true" /></span>
    <div className="min-w-0 flex-1 basis-56">
      <p className="text-sm font-medium">{app.name}</p>
      <p className="text-xs text-muted-foreground">{app.description}</p>
      {(facts || app.note) && <p className="mt-0.5 text-xs text-muted-foreground">{[facts && facts[0].toUpperCase() + facts.slice(1) + ".", app.note].filter(Boolean).join(" ")}</p>}
    </div>
    <StatePill state={app.state} />
    {app.id === "zapier" ? <Button variant="outline" size="sm" onClick={zapier.onToggle} aria-expanded={zapier.open} aria-controls="zapier" data-testid="zapier-setup">{action}</Button>
      : app.href && <Button variant="outline" size="sm" nativeButton={false} render={<Link href={app.href} />}>{action}<ChevronRight aria-hidden="true" /></Button>}
    {app.id === "zapier" && zapier.open && <div className="basis-full">{zapier.panel}</div>}
  </li>;
}

/** The apps in three groups. A planned app has no button. */
export function AppsList({ apps, zapier }: { apps: IntegrationApp[]; zapier: Zapier }) {
  const groups = [
    { id: "connected", title: "Connected", apps: apps.filter(app => app.state === "CONNECTED" || app.state === "ATTENTION"), empty: "Nothing is connected yet." },
    { id: "available", title: "Available", apps: apps.filter(app => app.state === "NOT_CONNECTED"), empty: "Every available app is connected." },
    { id: "planned", title: "Planned", apps: apps.filter(app => app.state === "PLANNED"), empty: "" },
  ];
  return <>{groups.filter(group => group.apps.length || group.empty).map(group => <section key={group.id} className="overflow-hidden rounded-lg border bg-card" aria-labelledby={`apps-${group.id}`} data-testid={`apps-${group.id}`}>
    <header className="border-b px-4 py-3"><h2 id={`apps-${group.id}`} className="text-sm font-semibold">{group.title}</h2></header>
    {group.apps.length ? <ul className="divide-y">{group.apps.map(app => <AppRow key={app.id} app={app} zapier={zapier} />)}</ul> : <p className="px-4 py-5 text-sm text-muted-foreground">{group.empty}</p>}
  </section>)}</>;
}
