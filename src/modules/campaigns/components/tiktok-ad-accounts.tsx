"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CircleAlert, Copy, Link2, LoaderCircle, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { communicationsGet } from "@/modules/communications/client";
import { leadRequest } from "@/modules/leads/client";
import { formatLeadDate } from "@/modules/leads/components/lead-ui";
import type { TikTokAdsAccountsView } from "../server/tiktok-ads";

/*
 * Phase 7F.4b: TikTok ad accounts (docs/CAMPAIGNS_PLAN.md). Owners and administrators authorize EstateOS's TikTok app,
 * choose which of the authorized ad accounts to connect, sync them now, or disconnect them. EstateOS only reads spend per
 * campaign and day. The URL parameters tip lets each lead carry its campaign's name, so leads and spend meet.
 */

const NOTICES: Record<string, string> = {
  STATE_INVALID: "The TikTok authorization expired or could not be confirmed. Please connect again.",
  DENIED: "TikTok authorization was cancelled, so no ad account was connected.",
  NO_ACCOUNTS: "No TikTok ad account was authorized. Connect again and tick your company's ad accounts in TikTok's window.",
  NO_TOKEN: "TikTok did not return access. Please authorize again.",
  NOT_ALLOWED: "Only owners and administrators can connect ad accounts.",
};

type Choice = { advertiserId: string; name: string; currency: string; timeZone: string | null; connectedHere: boolean; connectedElsewhere: boolean };

export function TikTokAdAccounts({ data, organizationId, notice }: { data: TikTokAdsAccountsView; organizationId: string; notice: { kind: "choose" | "failed" | null; reason: string | null } }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function connect() {
    setBusy("connect");
    try {
      const result = await leadRequest<{ authorizationUrl: string }>("/api/campaigns/tiktok/connect", "POST", {}, organizationId);
      window.location.assign(result.authorizationUrl);
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "TikTok authorization could not be started."); setBusy(null); }
  }
  async function sync(id: string) {
    setBusy(`sync:${id}`);
    try {
      const result = await leadRequest<{ status: string; campaigns: number; days: number; errorCode?: string }>(`/api/campaigns/tiktok/accounts/${id}/sync`, "POST", {}, organizationId);
      if (result.status === "SYNCED") toast.success(`Synced: ${result.campaigns} ${result.campaigns === 1 ? "campaign" : "campaigns"}, ${result.days} days of spend.`);
      else toast.error(result.status === "NEEDS_RECONNECT" ? "TikTok no longer accepts this connection. Connect TikTok again." : `TikTok did not answer (${result.errorCode ?? "error"}). It will try again within the hour.`);
      router.refresh();
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "The sync could not start."); }
    finally { setBusy(null); }
  }
  async function copyParameters() {
    try { await navigator.clipboard.writeText(data.setup.urlParameters); toast.success("Copied. Paste it in TikTok Ads Manager: the ad's destination → URL parameters."); }
    catch { toast.error("Copy it by hand: select the text and copy."); }
  }

  const failed = notice.kind === "failed" ? NOTICES[notice.reason ?? ""] ?? `TikTok ad accounts were not connected (${notice.reason ?? "error"}). Please try again.` : null;
  return <section className="space-y-3" aria-labelledby="tiktok-ads-heading" data-testid="tiktok-ad-accounts">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="tiktok-ads-heading" className="text-base font-semibold">TikTok</h2>
        <p className="text-sm text-muted-foreground">Connect TikTok ad accounts to read each campaign&apos;s daily spend. EstateOS only reads.</p></div>
      {data.setup.enabled && <Button onClick={() => void connect()} disabled={busy !== null} variant="outline">
        {busy === "connect" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />}Connect TikTok</Button>}
    </div>
    {failed && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{failed}</p>}
    {!data.setup.enabled && <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">Connecting TikTok is not set up on this server yet. Missing: {data.setup.missing.join(", ")}.</p>}
    {notice.kind === "choose" && <ChooseAccounts organizationId={organizationId} />}
    <Card><CardContent className="p-0">
      {data.accounts.length === 0 ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">No TikTok ad accounts connected. Until then, TikTok spend can be added by hand on each campaign.</p>
        : <ul className="divide-y">{data.accounts.map(account => <li key={account.id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="tiktok-ad-account">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-medium">{account.name}{account.status === "NEEDS_RECONNECT" ? <Badge variant="destructive">Connect again</Badge> : <Badge variant="secondary">Connected</Badge>}</p>
            <p className="text-xs text-muted-foreground">{account.advertiserId} · {account.currency}{account.timeZone ? ` · ${account.timeZone}` : ""}</p>
            <p className="text-xs text-muted-foreground">{account.lastSyncedAt ? `Last read ${formatLeadDate(account.lastSyncedAt, true)}` : "Not read yet"}</p>
            {account.lastErrorCode && <p className="mt-1 flex items-center gap-1 text-xs text-destructive"><CircleAlert className="size-3.5" aria-hidden="true" />Last attempt failed ({account.lastErrorCode}).</p>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void sync(account.id)}>{busy === `sync:${account.id}` ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}Sync now</Button>
            <DisconnectButton organizationId={organizationId} account={account} />
          </div>
        </li>)}</ul>}
    </CardContent></Card>
    <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm" data-testid="tiktok-url-parameters">
      <p className="font-medium">Let each TikTok lead carry its campaign</p>
      <p className="mt-0.5 text-xs text-muted-foreground">TikTok fills in the campaign&apos;s name in links. Add this to each ad&apos;s destination in TikTok Ads Manager under <span className="font-medium">URL parameters</span>; leads then join the campaign whose spend EstateOS reads.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border bg-background px-2 py-1 text-xs">{data.setup.urlParameters}</code>
        <Button size="sm" variant="outline" onClick={() => void copyParameters()}><Copy aria-hidden="true" />Copy</Button>
      </div>
    </div>
  </section>;
}

/** After TikTok's authorization: the ad accounts the person authorized, to choose which to connect. */
function ChooseAccounts({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    communicationsGet<{ accounts: Choice[] }>("/api/campaigns/tiktok/pending", "Your TikTok ad accounts could not be loaded.")
      .then(result => { if (!cancelled) { setChoices(result.accounts); setChosen(result.accounts.filter(item => !item.connectedElsewhere && !item.connectedHere).map(item => item.advertiserId)); } },
        caught => { if (!cancelled) setError(caught instanceof Error ? caught.message : "The ad accounts could not be loaded."); });
    return () => { cancelled = true; };
  }, [organizationId]);
  async function save() {
    setSaving(true);
    try {
      const result = await leadRequest<{ connected: string[]; skipped: string[] }>("/api/campaigns/tiktok/accounts", "POST", { advertiserIds: chosen }, organizationId);
      toast.success(`Connected: ${result.connected.join(", ")}. Their last 90 days of spend are being read.${result.skipped.length ? ` Not connected (another company has them): ${result.skipped.join(", ")}.` : ""}`);
      router.replace("/workspace/marketing/ad-accounts");
      router.refresh();
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "The ad accounts could not be connected."); }
    finally { setSaving(false); }
  }
  if (error) return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>;
  if (!choices) return <p role="status" className="flex items-center gap-2 rounded-lg border px-4 py-3 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading your TikTok ad accounts…</p>;
  if (!choices.length) return <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">The TikTok authorization has expired. Connect TikTok again.</p>;
  return <Card data-testid="tiktok-ads-choose"><CardContent className="space-y-3 p-4">
    <div><p className="font-medium">Choose the TikTok ad accounts to connect</p>
      <p className="text-xs text-muted-foreground">These are the ad accounts you authorized in TikTok&apos;s window. Connect only your company&apos;s own.</p></div>
    <ul className="max-h-80 space-y-1 overflow-y-auto">{choices.map(item => <li key={item.advertiserId}>
      <label className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${item.connectedElsewhere ? "opacity-60" : "cursor-pointer hover:bg-muted/40"}`}>
        <input type="checkbox" className="size-4 accent-primary" disabled={item.connectedElsewhere || saving} checked={chosen.includes(item.advertiserId)}
          onChange={event => setChosen(current => event.target.checked ? [...current, item.advertiserId] : current.filter(id => id !== item.advertiserId))} />
        <span className="min-w-0 flex-1"><span className="font-medium">{item.name}</span>
          <span className="block text-xs text-muted-foreground">{item.advertiserId} · {item.currency}{item.timeZone ? ` · ${item.timeZone}` : ""}</span></span>
        {item.connectedHere && <Badge variant="secondary">Connected</Badge>}
        {item.connectedElsewhere && <Badge variant="outline">Another company has it</Badge>}
      </label></li>)}</ul>
    <div className="flex justify-end gap-2">
      <Button variant="ghost" disabled={saving} onClick={() => router.replace("/workspace/marketing/ad-accounts")}>Cancel</Button>
      <Button disabled={saving || !chosen.length} onClick={() => void save()}>{saving && <LoaderCircle className="animate-spin" aria-hidden="true" />}Connect {chosen.length || ""} selected</Button>
    </div>
  </CardContent></Card>;
}

function DisconnectButton({ organizationId, account }: { organizationId: string; account: { id: string; name: string } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  async function disconnect() {
    setPending(true);
    try { await leadRequest(`/api/campaigns/tiktok/accounts/${account.id}/disconnect`, "POST", {}, organizationId); toast.success("TikTok ad account disconnected."); setOpen(false); router.refresh(); }
    catch (caught) { toast.error(caught instanceof Error ? caught.message : "The ad account could not be disconnected."); }
    finally { setPending(false); }
  }
  return <Dialog open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
    <DialogTrigger render={<Button variant="ghost" size="sm" />}><Unplug aria-hidden="true" />Disconnect</DialogTrigger>
    <DialogContent className="sm:max-w-sm">
      <DialogHeader><DialogTitle>Disconnect {account.name}?</DialogTitle><DialogDescription>Its access is deleted and its spend is no longer read. Spend already read stays on its campaigns.</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="destructive" disabled={pending} onClick={() => void disconnect()}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}Disconnect</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
