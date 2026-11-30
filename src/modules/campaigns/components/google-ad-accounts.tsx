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
import type { GoogleAdsAccountsView } from "../server/google-ads";

/*
 * Phase 7F.4a: Google Ads accounts (docs/CAMPAIGNS_PLAN.md). Owners and administrators sign in with Google, choose which
 * of the accounts they can open to connect, sync them now, or disconnect them. EstateOS only reads cost per campaign and
 * day. The Final URL suffix tip lets each lead carry its campaign's ID, so leads and spend meet without typing.
 */

const NOTICES: Record<string, string> = {
  STATE_INVALID: "The Google sign-in expired or could not be confirmed. Please connect again.",
  DENIED: "Google sign-in was cancelled, so no account was connected.",
  NO_ACCOUNTS: "That Google account cannot open any Google Ads account. Sign in with the Google account that has access to your Google Ads.",
  SCOPE_MISSING: "EstateOS needs permission to read your Google Ads data. Connect again and allow it.",
  NO_REFRESH_TOKEN: "Google did not give lasting access. Connect again and allow access.",
  NOT_ALLOWED: "Only owners and administrators can connect ad accounts.",
};

type Choice = { customerId: string; label: string; name: string; currency: string; timeZone: string | null; loginCustomerId: string | null; test: boolean; connectedHere: boolean; connectedElsewhere: boolean };

export function GoogleAdAccounts({ data, organizationId, notice }: { data: GoogleAdsAccountsView; organizationId: string; notice: { kind: "choose" | "failed" | null; reason: string | null } }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function connect() {
    setBusy("connect");
    try {
      const result = await leadRequest<{ authorizationUrl: string }>("/api/campaigns/google/connect", "POST", {}, organizationId);
      window.location.assign(result.authorizationUrl);
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "Google sign-in could not be started."); setBusy(null); }
  }
  async function sync(id: string) {
    setBusy(`sync:${id}`);
    try {
      const result = await leadRequest<{ status: string; campaigns: number; days: number; errorCode?: string }>(`/api/campaigns/google/accounts/${id}/sync`, "POST", {}, organizationId);
      if (result.status === "SYNCED") toast.success(`Synced: ${result.campaigns} ${result.campaigns === 1 ? "campaign" : "campaigns"}, ${result.days} days of spend.`);
      else toast.error(result.status === "NEEDS_RECONNECT" ? "Google no longer accepts this connection. Connect Google Ads again." : `Google did not answer (${result.errorCode ?? "error"}). It will try again within the hour.`);
      router.refresh();
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "The sync could not start."); }
    finally { setBusy(null); }
  }
  async function copySuffix() {
    try { await navigator.clipboard.writeText(data.setup.finalUrlSuffix); toast.success("Copied. Paste it in Google Ads: Admin → Account settings → Tracking → Final URL suffix."); }
    catch { toast.error("Copy it by hand: select the text and copy."); }
  }

  const failed = notice.kind === "failed" ? NOTICES[notice.reason ?? ""] ?? `Google Ads was not connected (${notice.reason ?? "error"}). Please try again.` : null;
  return <section className="space-y-3" aria-labelledby="google-ads-heading" data-testid="google-ad-accounts">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="google-ads-heading" className="text-base font-semibold">Google Ads</h2>
        <p className="text-sm text-muted-foreground">Connect Google Ads accounts to read each campaign&apos;s daily cost. EstateOS only reads.</p></div>
      {data.setup.enabled && <Button onClick={() => void connect()} disabled={busy !== null} variant="outline">
        {busy === "connect" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />}Connect Google Ads</Button>}
    </div>
    {failed && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{failed}</p>}
    {!data.setup.enabled && <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">Connecting Google Ads is not set up on this server yet. Missing: {data.setup.missing.join(", ")}.</p>}
    {notice.kind === "choose" && <ChooseAccounts organizationId={organizationId} />}
    <Card><CardContent className="p-0">
      {data.accounts.length === 0 ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">No Google Ads accounts connected. Until then, Google spend can be added by hand on each campaign.</p>
        : <ul className="divide-y">{data.accounts.map(account => <li key={account.id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="google-ad-account">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-medium">{account.name}{account.status === "NEEDS_RECONNECT" ? <Badge variant="destructive">Connect again</Badge> : <Badge variant="secondary">Connected</Badge>}</p>
            <p className="text-xs text-muted-foreground">{account.label} · {account.currency}{account.timeZone ? ` · ${account.timeZone}` : ""}{account.viaManager ? ` · through manager ${account.viaManager}` : ""}</p>
            <p className="text-xs text-muted-foreground">{account.lastSyncedAt ? `Last read ${formatLeadDate(account.lastSyncedAt, true)}` : "Not read yet"}</p>
            {account.lastErrorCode && <p className="mt-1 flex items-center gap-1 text-xs text-destructive"><CircleAlert className="size-3.5" aria-hidden="true" />Last attempt failed ({account.lastErrorCode}).</p>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void sync(account.id)}>{busy === `sync:${account.id}` ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}Sync now</Button>
            <DisconnectButton organizationId={organizationId} account={account} />
          </div>
        </li>)}</ul>}
    </CardContent></Card>
    <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm" data-testid="google-final-url-suffix">
      <p className="font-medium">Let each Google lead carry its campaign</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Google can&apos;t put a campaign&apos;s name in links, but it fills in its ID. Paste this in Google Ads under Admin → Account settings → Tracking → <span className="font-medium">Final URL suffix</span>; leads then join the campaign whose spend EstateOS reads. Naming <code>utm_campaign</code> after the campaign works too.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border bg-background px-2 py-1 text-xs">{data.setup.finalUrlSuffix}</code>
        <Button size="sm" variant="outline" onClick={() => void copySuffix()}><Copy aria-hidden="true" />Copy</Button>
      </div>
    </div>
  </section>;
}

/** After Google's sign-in: the accounts the person can open, to choose which to connect (an agency may see many). */
function ChooseAccounts({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    communicationsGet<{ accounts: Choice[] }>("/api/campaigns/google/pending", "Your Google Ads accounts could not be loaded.")
      .then(result => { if (!cancelled) { setChoices(result.accounts); setChosen(result.accounts.filter(item => !item.connectedElsewhere && !item.connectedHere).map(item => item.customerId)); } },
        caught => { if (!cancelled) setError(caught instanceof Error ? caught.message : "The accounts could not be loaded."); });
    return () => { cancelled = true; };
  }, [organizationId]);
  async function save() {
    setSaving(true);
    try {
      const result = await leadRequest<{ connected: string[]; skipped: string[] }>("/api/campaigns/google/accounts", "POST", { customerIds: chosen }, organizationId);
      toast.success(`Connected: ${result.connected.join(", ")}. Their last 90 days of spend are being read.${result.skipped.length ? ` Not connected (another company has them): ${result.skipped.join(", ")}.` : ""}`);
      router.replace("/workspace/marketing/ad-accounts");
      router.refresh();
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "The accounts could not be connected."); }
    finally { setSaving(false); }
  }
  if (error) return <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>;
  if (!choices) return <p role="status" className="flex items-center gap-2 rounded-lg border px-4 py-3 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading your Google Ads accounts…</p>;
  if (!choices.length) return <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">The Google sign-in has expired. Connect Google Ads again.</p>;
  return <Card data-testid="google-ads-choose"><CardContent className="space-y-3 p-4">
    <div><p className="font-medium">Choose the Google Ads accounts to connect</p>
      <p className="text-xs text-muted-foreground">These are the accounts your Google sign-in can open, including client accounts of managers. Connect only your company&apos;s own.</p></div>
    <ul className="max-h-80 space-y-1 overflow-y-auto">{choices.map(item => <li key={item.customerId}>
      <label className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${item.connectedElsewhere ? "opacity-60" : "cursor-pointer hover:bg-muted/40"}`}>
        <input type="checkbox" className="size-4 accent-primary" disabled={item.connectedElsewhere || saving} checked={chosen.includes(item.customerId)}
          onChange={event => setChosen(current => event.target.checked ? [...current, item.customerId] : current.filter(id => id !== item.customerId))} />
        <span className="min-w-0 flex-1"><span className="font-medium">{item.name}</span>
          <span className="block text-xs text-muted-foreground">{item.label} · {item.currency}{item.loginCustomerId ? " · through a manager account" : ""}{item.test ? " · test account" : ""}</span></span>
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
    try { await leadRequest(`/api/campaigns/google/accounts/${account.id}/disconnect`, "POST", {}, organizationId); toast.success("Google Ads account disconnected."); setOpen(false); router.refresh(); }
    catch (caught) { toast.error(caught instanceof Error ? caught.message : "The account could not be disconnected."); }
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
