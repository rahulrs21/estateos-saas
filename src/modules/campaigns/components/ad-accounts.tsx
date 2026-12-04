"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Link2, LoaderCircle, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { leadRequest } from "@/modules/leads/client";
import { formatLeadDate } from "@/modules/leads/components/lead-ui";
import type { MetaAdAccountsView } from "../server/meta-ads";
import { AccountRow, CardNotice, NoAccounts, ProviderCard } from "./ad-account-ui";

/*
 * Phase 7F.2: Meta ad accounts (docs/CAMPAIGNS_PLAN.md). Owners and administrators connect ad accounts with Facebook's
 * sign-in (read-only, ads_read), sync them now, or disconnect them. Spend is read every 6 hours.
 */

const NOTICES: Record<string, string> = {
  STATE_INVALID: "The Facebook sign-in expired or could not be confirmed. Please connect again.",
  DENIED: "Facebook sign-in was cancelled, so no ad account was connected.",
  NO_ACCOUNTS: "No ad account was shared. Connect again and choose your ad accounts in Facebook's window.",
  ALL_TAKEN: "Every ad account you shared is already connected to another EstateOS company.",
  NOT_ALLOWED: "Only owners and administrators can connect ad accounts.",
};

export function AdAccounts({ data, organizationId, notice }: { data: MetaAdAccountsView; organizationId: string; notice: { kind: "connected" | "failed" | null; reason: string | null } }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function connect() {
    setBusy("connect");
    try {
      const result = await leadRequest<{ authorizationUrl: string }>("/api/campaigns/meta/connect", "POST", {}, organizationId);
      window.location.assign(result.authorizationUrl);
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "Facebook sign-in could not be started."); setBusy(null); }
  }
  async function sync(id: string) {
    setBusy(`sync:${id}`);
    try {
      const result = await leadRequest<{ status: string; campaigns: number; days: number; errorCode?: string }>(`/api/campaigns/meta/accounts/${id}/sync`, "POST", {}, organizationId);
      if (result.status === "SYNCED") toast.success(`Synced: ${result.campaigns} ${result.campaigns === 1 ? "campaign" : "campaigns"}, ${result.days} days of spend.`);
      else toast.error(result.status === "NEEDS_RECONNECT" ? "Meta no longer accepts this connection. Connect the ad account again." : `Meta did not answer (${result.errorCode ?? "error"}). It will try again within the hour.`);
      router.refresh();
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "The sync could not start."); }
    finally { setBusy(null); }
  }

  const failed = notice.kind === "failed" ? NOTICES[notice.reason ?? ""] ?? `The ad accounts were not connected (${notice.reason ?? "error"}). Please try again.` : null;
  const personal = data.accounts.some(account => account.tokenExpiresAt);
  return <ProviderCard id="meta-ads-heading" mark="M" markClass="bg-blue-600 text-white" title="Meta" description="Facebook and Instagram ad accounts. Spend per campaign is read every 6 hours." testId="meta-ad-accounts"
    action={data.setup.enabled ? <Button onClick={() => void connect()} disabled={busy !== null}>{busy === "connect" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />}Connect Meta ad accounts</Button> : undefined}
    footer={<p className="text-[11px] leading-5 text-muted-foreground">The first read covers 90 days; later reads the last 3, which Meta still revises. Amounts stay in the ad account&apos;s currency. Leads from Meta lead ads and WhatsApp ads join the campaign Meta reports for their ad.{personal ? " Access from a personal sign-in lasts about 60 days; connect again before it ends." : ""}</p>}>
    {notice.kind === "connected" && <CardNotice tone="success">Ad accounts connected. Their last 90 days of spend are being read.</CardNotice>}
    {failed && <CardNotice tone="error">{failed}</CardNotice>}
    {!data.setup.enabled && <CardNotice tone="warning">Connecting ad accounts is not set up on this server yet. Missing: {data.setup.missing.join(", ")}.</CardNotice>}
    {data.accounts.length === 0 ? <NoAccounts title="No ad accounts connected" description="Connect a Meta ad account to read its campaigns' daily spend. Until then, spend can be added by hand on each campaign." />
      : <ul className="divide-y">{data.accounts.map(account => <AccountRow key={account.id} testId="ad-account" name={account.name} needsReconnect={account.status === "NEEDS_RECONNECT"}
        details={`act_${account.adAccountId} · ${account.currency}${account.timeZone ? ` · ${account.timeZone}` : ""}`}
        lastRead={`${account.lastSyncedAt ? `Last read ${formatLeadDate(account.lastSyncedAt, true)}` : "Not read yet"}${account.tokenExpiresAt ? ` · access until ${formatLeadDate(account.tokenExpiresAt)}` : ""}`}
        errorCode={account.lastErrorCode}
        actions={<>
          <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void sync(account.id)}>{busy === `sync:${account.id}` ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}Sync now</Button>
          <DisconnectButton organizationId={organizationId} account={account} />
        </>} />)}</ul>}
  </ProviderCard>;
}

function DisconnectButton({ organizationId, account }: { organizationId: string; account: { id: string; name: string } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  async function disconnect() {
    setPending(true);
    try { await leadRequest(`/api/campaigns/meta/accounts/${account.id}/disconnect`, "POST", {}, organizationId); toast.success("Ad account disconnected."); setOpen(false); router.refresh(); }
    catch (caught) { toast.error(caught instanceof Error ? caught.message : "The ad account could not be disconnected."); }
    finally { setPending(false); }
  }
  return <Dialog open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
    <DialogTrigger render={<Button variant="outline" size="sm" />}><Unplug aria-hidden="true" />Disconnect</DialogTrigger>
    <DialogContent className="sm:max-w-sm">
      <DialogHeader><DialogTitle>Disconnect {account.name}?</DialogTitle><DialogDescription>Its access is deleted and its spend is no longer read. Spend already read stays on its campaigns.</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="destructive" disabled={pending} onClick={() => void disconnect()}>{pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}Disconnect</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
