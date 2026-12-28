"use client";

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ZAPIER_SCOPES, type ApiScope } from "../model";
import type { IntegrationsView } from "../server/settings";
import { ApiKeys, CreateKeyDialog } from "./api-keys";
import { AppsList } from "./apps-list";
import { Webhooks } from "./webhooks";

const ZAPIER_STEPS = [
  "Create an API key for Zapier and copy it. Keep “Zapier” in its name, so its status can be shown here.",
  "Open the EstateOS invitation link for Zapier. Ask the EstateOS team for it, because the app is private.",
  "In Zapier, choose EstateOS, paste the key, and build your Zap.",
];

/** Settings → Integrations: connected apps, API keys and webhooks (OWNER or ADMIN). */
export function IntegrationsSettings({ organizationId }: { organizationId: string }) {
  const [data, setData] = useState<IntegrationsView | null>(null);
  const [error, setError] = useState("");
  const [newKey, setNewKey] = useState<{ name: string; scopes: readonly ApiScope[] } | null>(null);
  const [zapier, setZapier] = useState(false);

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

  return <div className="space-y-4">
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
    <AppsList apps={data.apps} zapier={{ open: zapier, onToggle: () => setZapier(open => !open), panel: <section id="zapier" className="rounded-lg border bg-muted/30 px-4 py-3" aria-labelledby="zapier-title" data-testid="zapier-panel">
      <h3 id="zapier-title" className="text-sm font-semibold">Connect Zapier</h3>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">{ZAPIER_STEPS.map(step => <li key={step}>{step}</li>)}</ol>
      <p className="mt-2 text-xs text-muted-foreground">Tested with a live Zapier account: New Lead, Create Lead, Find Lead and Add Note to Lead. The other triggers are not tested live yet, so try them with test data first.</p>
      <Button size="sm" className="mt-3" onClick={() => setNewKey({ name: "Zapier", scopes: ZAPIER_SCOPES })} data-testid="zapier-key">Create a key for Zapier</Button>
    </section> }} />
    <ApiKeys keys={data.keys} organizationId={organizationId} onNew={() => setNewKey({ name: "", scopes: ["leads:read"] })} onChanged={() => void load()} />
    <Webhooks webhooks={data.webhooks} ready={data.webhooksReady} organizationId={organizationId} onChanged={() => void load()} />
    {newKey && <CreateKeyDialog preset={newKey} organizationId={organizationId} onClose={() => setNewKey(null)} onCreated={() => void load()} />}
  </div>;
}
