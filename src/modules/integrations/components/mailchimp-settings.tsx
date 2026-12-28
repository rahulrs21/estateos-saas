"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { leadRequest } from "@/modules/leads/client";
import { formatLeadDate, LeadFormMessage, selectClassName } from "@/modules/leads/components/lead-ui";
import type { MailchimpView } from "../server/mailchimp";
import type { Audience } from "../server/mailchimp-api";
import { AppLogo } from "./app-logo";
import { StatePill } from "./apps-list";

const PATH = "/api/settings/integrations/mailchimp";
const message = (caught: unknown, fallback: string) => caught instanceof Error ? caught.message : fallback;
async function get<T>(path: string, fallback: string): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
  const result = await response.json().catch(() => ({})) as { data?: T; error?: { message?: string } };
  if (!response.ok || !result.data) throw new Error(result.error?.message || fallback);
  return result.data;
}

function AudiencePicker({ current, organizationId, onChosen, onCancel }: { current: string | null; organizationId: string; onChosen: () => void; onCancel: (() => void) | null }) {
  const [audiences, setAudiences] = useState<Audience[] | null>(null);
  const [chosen, setChosen] = useState(current ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void get<{ audiences: Audience[] }>(`${PATH}/audiences`, "The audiences could not be loaded.")
      .then(data => { if (active) { setAudiences(data.audiences); setChosen(value => data.audiences.some(item => item.id === value) ? value : data.audiences.length === 1 ? data.audiences[0].id : ""); } })
      .catch(caught => { if (active) setError(message(caught, "The audiences could not be loaded.")); });
    return () => { active = false; };
  }, []);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await leadRequest(`${PATH}/audience`, "POST", { audienceId: chosen }, organizationId); toast.success("Audience saved. Contacts are sent within a few minutes."); onChosen(); }
    catch (caught) { setError(message(caught, "The audience could not be saved.")); }
    finally { setBusy(false); }
  }
  return <form onSubmit={save} className="space-y-3 px-4 py-4" data-testid="mailchimp-audiences">
    <LeadFormMessage message={error} />
    {!audiences ? !error && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading audiences…</p>
      : !audiences.length ? <p className="text-sm text-muted-foreground">This Mailchimp account has no audience yet. Create one in Mailchimp, then reload this page.</p>
      : <div className="max-w-md space-y-1.5"><Label htmlFor="mailchimp-audience">Audience</Label>
        <select id="mailchimp-audience" className={selectClassName} value={chosen} onChange={event => setChosen(event.target.value)} required><option value="">Choose an audience</option>{audiences.map(item => <option key={item.id} value={item.id}>{item.name} ({item.members.toLocaleString("en")} contacts)</option>)}</select></div>}
    <div className="flex gap-2"><Button type="submit" size="sm" disabled={busy || !chosen} data-testid="mailchimp-save-audience">{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Use this audience</Button>{onCancel && <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>}</div>
  </form>;
}

function Disconnect({ organizationId, onClose, onDone }: { organizationId: string; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true); setError("");
    try { await leadRequest(`${PATH}/disconnect`, "POST", {}, organizationId); toast.success("Mailchimp disconnected."); onDone(); }
    catch (caught) { setError(message(caught, "Mailchimp could not be disconnected.")); setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="sm:max-w-lg">
    <DialogHeader><DialogTitle>Disconnect Mailchimp?</DialogTitle><DialogDescription>EstateOS stops sending contacts and deletes its access. People already in Mailchimp stay there, and marketing consents stay in EstateOS. Later withdrawals will no longer reach Mailchimp, so unsubscribe those people there yourself.</DialogDescription></DialogHeader>
    <p className="text-sm text-muted-foreground">To end the access on Mailchimp’s side too, remove EstateOS from the connected apps in your Mailchimp account.</p>
    <LeadFormMessage message={error} />
    <DialogFooter><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="destructive" onClick={() => void run()} disabled={busy} data-testid="mailchimp-disconnect-confirm">{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Disconnect</Button></DialogFooter>
  </DialogContent></Dialog>;
}

/** Settings → Integrations → Mailchimp (OWNER or ADMIN). */
export function MailchimpSettings({ organizationId }: { organizationId: string }) {
  const [data, setData] = useState<MailchimpView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"connect" | "sync" | null>(null);
  const [changing, setChanging] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const load = useCallback(async () => {
    try { setData(await get<MailchimpView>(PATH, "Mailchimp could not be loaded.")); setError(""); }
    catch (caught) { setError(message(caught, "Mailchimp could not be loaded.")); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the first load of a client-fetched view
  useEffect(() => { void load(); }, [load]);

  async function connect() {
    setBusy("connect");
    try { const { authorizationUrl } = await leadRequest<{ authorizationUrl: string }>(`${PATH}/connect`, "POST", {}, organizationId); window.location.assign(authorizationUrl); }
    catch (caught) { toast.error(message(caught, "The sign-in could not be started.")); setBusy(null); }
  }
  async function sync() {
    setBusy("sync");
    try {
      const { counts } = await leadRequest<{ counts: { sent: number; unsubscribed: number; failed: number } | null }>(`${PATH}/sync`, "POST", {}, organizationId);
      toast.success(!counts ? "Nothing to send: everything is up to date." : `${counts.sent} sent, ${counts.unsubscribed} unsubscribed${counts.failed ? `, ${counts.failed} not accepted` : ""}.`);
      await load();
    } catch (caught) { toast.error(message(caught, "Mailchimp could not be synced.")); }
    finally { setBusy(null); }
  }

  if (error && !data) return <div className="flex flex-col items-center gap-3 rounded-lg border bg-card px-6 py-12 text-center text-sm"><p role="alert" className="text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div>;
  if (!data) return <div role="status" className="flex items-center justify-center gap-2 rounded-lg border bg-card px-6 py-14 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading Mailchimp…</div>;
  const { connection, counts } = data;
  const active = connection?.status === "ACTIVE";
  const connectButton = (label: string) => <Button size="sm" onClick={() => void connect()} disabled={!data.enabled || busy !== null} data-testid="mailchimp-connect">{busy === "connect" && <LoaderCircle className="animate-spin" aria-hidden="true" />}{label}</Button>;

  return <div className="space-y-4">
    <Link href="/settings/integrations" className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" aria-hidden="true" />Back to integrations</Link>
    <section className="overflow-hidden rounded-lg border bg-card" aria-labelledby="mailchimp-connection" data-testid="mailchimp-connection">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"><div className="flex items-center gap-3"><AppLogo id="mailchimp" /><h2 id="mailchimp-connection" className="text-sm font-semibold">Mailchimp account</h2></div>
        <StatePill state={!connection ? "NOT_CONNECTED" : active ? "CONNECTED" : "ATTENTION"} label={connection?.status === "CHOOSE_AUDIENCE" ? "Choose an audience" : undefined} /></header>
      {!connection ? <div className="space-y-3 px-4 py-4 text-sm">
        <p className="text-muted-foreground">Sign in to your company’s Mailchimp account, then choose the audience. EstateOS adds a contact only after a marketing consent is recorded on the contact’s page.</p>
        {!data.enabled && <p className="text-muted-foreground" data-testid="mailchimp-not-configured">Mailchimp is not set up on this server yet. Ask the EstateOS team.</p>}
        {connectButton("Connect Mailchimp")}
      </div> : <>
        {connection.problem && <p role="alert" className="border-b bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-300">{connection.problem}</p>}
        <dl className="grid gap-4 px-4 py-4 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Account</dt><dd className="mt-1 font-medium break-words">{connection.account}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Audience</dt><dd className="mt-1 font-medium break-words" data-testid="mailchimp-audience-name">{connection.status === "CHOOSE_AUDIENCE" ? "Not chosen" : connection.audience}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Connected</dt><dd className="mt-1">{formatLeadDate(connection.connectedAt, true)} by {connection.connectedBy}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Last sync</dt><dd className="mt-1">{connection.lastSyncedAt ? formatLeadDate(connection.lastSyncedAt, true) : "Not yet"}</dd></div>
        </dl>
        {active && <p className="px-4 pb-4 text-xs text-muted-foreground">{connection.instantUnsubscribes ? "When someone unsubscribes in Mailchimp, their consent ends here straight away." : "Unsubscribes are read from Mailchimp every hour."}</p>}
        {(connection.status === "CHOOSE_AUDIENCE" || changing) ? <div className="border-t">{changing && <p className="px-4 pt-4 text-sm text-muted-foreground">Contacts who agreed are sent to the new audience. People already in the old one stay there, so unsubscribe or archive them in Mailchimp if they should not get both.</p>}
          <AudiencePicker current={connection.audienceId} organizationId={organizationId} onChosen={() => { setChanging(false); void load(); }} onCancel={changing ? () => setChanging(false) : null} /></div> : null}
        <div className="flex flex-wrap gap-2 border-t px-4 py-3">
          {connection.status === "NEEDS_RECONNECT" && connectButton("Connect again")}
          {active && <Button size="sm" variant="outline" onClick={() => void sync()} disabled={busy !== null} data-testid="mailchimp-sync">{busy === "sync" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}Sync now</Button>}
          {active && !changing && <Button size="sm" variant="outline" onClick={() => setChanging(true)}>Change audience</Button>}
          <Button size="sm" variant="ghost" onClick={() => setDisconnecting(true)} data-testid="mailchimp-disconnect">Disconnect</Button>
        </div>
      </>}
    </section>

    {active && <section className="overflow-hidden rounded-lg border bg-card" aria-labelledby="mailchimp-contacts" data-testid="mailchimp-counts">
      <header className="border-b px-4 py-3"><h2 id="mailchimp-contacts" className="text-sm font-semibold">Contacts</h2></header>
      <dl className="grid grid-cols-2 gap-4 px-4 py-4 text-sm lg:grid-cols-5">{([["Agreed to marketing", counts.agreed], ["In the audience", counts.subscribed], ["Waiting to be sent", counts.waiting], ["Left the audience", counts.left], ["Not accepted", counts.failed]] as const).map(([label, value]) =>
        <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value.toLocaleString("en")}</dd></div>)}</dl>
      {data.problems.length > 0 && <ul className="divide-y border-t" data-testid="mailchimp-problems">{data.problems.map(item => <li key={item.contactId} className="px-4 py-2.5 text-sm"><Link href={`/contacts/${item.contactId}`} className="font-medium underline-offset-4 hover:underline">{item.name}</Link><p className="break-words text-muted-foreground">{item.reason}</p></li>)}</ul>}
    </section>}

    <section className="rounded-lg border bg-card px-4 py-4 text-sm" aria-labelledby="mailchimp-rules">
      <h2 id="mailchimp-rules" className="font-semibold">What is sent</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        <li>Name, email address, phone number, and tags for the lead’s status, source and agent.</li>
        <li>Only contacts with a recorded marketing consent for their current address.</li>
        <li>Nobody who unsubscribed in Mailchimp is ever subscribed again by EstateOS.</li>
        <li>Withdrawing a consent in EstateOS unsubscribes the person in Mailchimp.</li>
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Not yet tested with a live Mailchimp account. Try it with test contacts first.</p>
    </section>
    {disconnecting && <Disconnect organizationId={organizationId} onClose={() => setDisconnecting(false)} onDone={() => { setDisconnecting(false); void load(); }} />}
  </div>;
}
