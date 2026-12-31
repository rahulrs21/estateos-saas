"use client";

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ZAPIER_SCOPES, type ApiScope } from "../model";
import type { IntegrationsView } from "../server/settings";
import { ApiKeys, CreateKeyDialog } from "./api-keys";
import { AppLogo } from "./app-logo";
import { AppsList } from "./apps-list";
import { Webhooks } from "./webhooks";

const ZAPIER_STEPS = [
  "Create an API key for Zapier and copy it. Keep “Zapier” in its name, so its status can be shown here.",
  "Open the EstateOS invitation link for Zapier. Ask the EstateOS team for it, because the app is private.",
  "In Zapier, choose EstateOS, paste the key, and build your Zap.",
];

export const INTEGRATION_TABS = ["apps", "keys", "webhooks"] as const;
export type IntegrationTab = (typeof INTEGRATION_TABS)[number];

/** Settings → Integrations: connected apps, API keys and webhooks (OWNER or ADMIN). */
export function IntegrationsSettings({ organizationId, initialTab = "apps" }: { organizationId: string; initialTab?: IntegrationTab }) {
  const [data, setData] = useState<IntegrationsView | null>(null);
  const [error, setError] = useState("");
  const [newKey, setNewKey] = useState<{ name: string; scopes: readonly ApiScope[] } | null>(null);
  const [zapier, setZapier] = useState(false);
  const [tab, setTab] = useState<IntegrationTab>(initialTab);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/settings/integrations", { credentials: "same-origin", cache: "no-store" });
      const result = await response.json() as { data?: IntegrationsView; error?: { message?: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message || "Integrations could not be loaded.");
      setData(result.data); setError("");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Integrations could not be loaded."); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the first load of a client-fetched view
  useEffect(() => { void load(); }, [load]);

  if (error && !data) return <div className="flex flex-col items-center gap-3 rounded-lg border bg-card px-6 py-12 text-center text-sm"><p role="alert" className="text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div>;
  if (!data) return <div role="status" className="flex items-center justify-center gap-2 rounded-lg border bg-card px-6 py-14 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading integrations…</div>;

  const tabHref = (id: IntegrationTab) => id === "apps" ? "/settings/integrations" : `/settings/integrations?tab=${id}`;
  const open = (id: IntegrationTab) => { setTab(id); window.history.replaceState(null, "", tabHref(id)); };
  const problem = data.webhooks.some(webhook => webhook.on && (webhook.failingSince || !webhook.creatorActive));
  const tabs: Array<{ id: IntegrationTab; title: string; count: number }> = [
    { id: "apps", title: "Apps", count: data.apps.filter(app => app.state === "CONNECTED" || app.state === "ATTENTION").length },
    { id: "keys", title: "API keys", count: data.keys.filter(key => key.state === "ACTIVE").length },
    { id: "webhooks", title: "Webhooks", count: data.webhooks.length },
  ];

  return <div className="space-y-5">
    <nav aria-label="Integrations" className="flex gap-5 overflow-x-auto border-b no-scrollbar">{tabs.map(item => <a key={item.id} href={tabHref(item.id)} aria-current={tab === item.id ? "page" : undefined} data-testid={`tab-${item.id}`}
      onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return; event.preventDefault(); open(item.id); }}
      className={cn("-mb-px flex items-center gap-2 border-b-2 px-0.5 pb-2.5 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === item.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
      {item.title}{item.count > 0 && <span className="rounded-full bg-muted px-1.5 text-[11px] leading-5 text-muted-foreground tabular-nums">{item.count}</span>}
      {item.id === "webhooks" && problem && <><span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" /><span className="sr-only">needs attention</span></>}</a>)}</nav>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
    {tab === "apps" && <AppsList apps={data.apps} onZapier={() => setZapier(true)} />}
    {tab === "keys" && <ApiKeys keys={data.keys} organizationId={organizationId} onNew={() => setNewKey({ name: "", scopes: ["leads:read"] })} onChanged={() => void load()} />}
    {tab === "webhooks" && <Webhooks webhooks={data.webhooks} ready={data.webhooksReady} organizationId={organizationId} onChanged={() => void load()} />}
    <Dialog open={zapier} onOpenChange={setZapier}><DialogContent className="sm:max-w-lg" data-testid="zapier-panel">
      <DialogHeader className="flex-row items-center gap-3"><AppLogo id="zapier" /><div className="space-y-1"><DialogTitle>Connect Zapier</DialogTitle><DialogDescription>Send leads to and from thousands of other apps.</DialogDescription></div></DialogHeader>
      <ol className="space-y-3 text-sm">{ZAPIER_STEPS.map((step, index) => <li key={step} className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold" aria-hidden="true">{index + 1}</span><span className="pt-0.5">{step}</span></li>)}</ol>
      <p className="text-xs leading-5 text-muted-foreground">Tested with a live Zapier account: New Lead, Create Lead, Find Lead and Add Note to Lead. The other triggers, including the deal ones, are not tested live yet, so try them with test data first. A key made before deals were added cannot read them: create a new key and reconnect Zapier.</p>
      <DialogFooter><Button variant="outline" onClick={() => { setZapier(false); open("keys"); }}>See API keys</Button>
        <Button onClick={() => { setZapier(false); setNewKey({ name: "Zapier", scopes: ZAPIER_SCOPES }); }} data-testid="zapier-key">Create a key for Zapier</Button></DialogFooter>
    </DialogContent></Dialog>
    {newKey && <CreateKeyDialog preset={newKey} organizationId={organizationId} onClose={() => setNewKey(null)} onCreated={() => void load()} />}
  </div>;
}
