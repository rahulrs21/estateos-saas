"use client";

import { useEffect, useState } from "react";
import { History, LoaderCircle, MoreHorizontal, Plus, RotateCcw, Trash2, Webhook } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { leadRequest } from "@/modules/leads/client";
import { formatLeadDate, LeadFormMessage } from "@/modules/leads/components/lead-ui";
import { deliveryErrorLabel, OFF_REASON_LABELS, WEBHOOK_EVENT_LABELS, WEBHOOK_EVENTS, isWebhookEvent, type WebhookEvent } from "../model";
import type { DeliveryView, WebhookView } from "../server/settings";
import { SecretOnce } from "./secret-once";

const PATH = "/api/settings/integrations/webhooks";
const message = (caught: unknown, fallback: string) => caught instanceof Error ? caught.message : fallback;
const eventLabel = (event: string) => isWebhookEvent(event) ? WEBHOOK_EVENT_LABELS[event] : event;

function AddWebhookDialog({ organizationId, onClose, onCreated }: { organizationId: string; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState<{ name: string; url: string; events: WebhookEvent[] }>({ name: "", url: "", events: ["lead.created"] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try { const result = await leadRequest<{ secret: string }>(PATH, "POST", form, organizationId); setSecret(result.secret); onCreated(); }
    catch (caught) { setError(message(caught, "The webhook could not be added.")); }
    finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
    {secret ? <>
      <DialogHeader><DialogTitle>Copy the signing secret now</DialogTitle><DialogDescription>It cannot be shown again. The receiving app uses it to check that messages really come from EstateOS.</DialogDescription></DialogHeader>
      <SecretOnce value={secret} label="Signing secret" testId="new-webhook-secret" />
      <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
    </> : <form onSubmit={submit} className="space-y-4">
      <DialogHeader><DialogTitle>Add a webhook</DialogTitle><DialogDescription>EstateOS sends a message to this address when something happens. Messages include customer details, so use only an address your company controls.</DialogDescription></DialogHeader>
      <div className="space-y-1.5"><Label htmlFor="webhook-name">Name</Label><Input id="webhook-name" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required minLength={2} maxLength={80} autoComplete="off" /></div>
      <div className="space-y-1.5"><Label htmlFor="webhook-url">Address</Label><Input id="webhook-url" type="url" value={form.url} onChange={event => setForm({ ...form, url: event.target.value })} required maxLength={2000} placeholder="https://" autoComplete="off" /></div>
      <fieldset className="space-y-1.5"><legend className="text-sm font-medium">Events</legend><div className="grid gap-x-4 rounded-lg border p-2 sm:grid-cols-2">{WEBHOOK_EVENTS.map(item => <label key={item} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted/40">
        <input type="checkbox" className="size-4 accent-primary" checked={form.events.includes(item)} onChange={event => setForm({ ...form, events: event.target.checked ? [...form.events, item] : form.events.filter(entry => entry !== item) })} />{WEBHOOK_EVENT_LABELS[item]}</label>)}</div></fieldset>
      <LeadFormMessage message={error} />
      <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !form.events.length} data-testid="add-webhook-submit">{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Add webhook</Button></DialogFooter>
    </form>}
  </DialogContent></Dialog>;
}

const DELIVERY_STATUS: Record<string, string> = { PENDING: "Waiting", SENDING: "Sending", DELIVERED: "Delivered", FAILED: "Failed" };

function DeliveriesDialog({ webhook, organizationId, onClose }: { webhook: WebhookView; organizationId: string; onClose: () => void }) {
  const [rows, setRows] = useState<DeliveryView[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const response = await fetch(`${PATH}/${webhook.id}/deliveries`, { credentials: "same-origin", cache: "no-store" });
        const result = await response.json() as { data?: { deliveries: DeliveryView[] }; error?: { message?: string } };
        if (!response.ok || !result.data) throw new Error(result.error?.message || "Deliveries could not be loaded.");
        if (current) { setRows(result.data.deliveries); setError(""); }
      } catch (caught) { if (current) setError(message(caught, "Deliveries could not be loaded.")); }
    })();
    return () => { current = false; };
  }, [webhook.id, version]);
  async function resend(id: string) {
    setBusy(id);
    try { await leadRequest(`/api/settings/integrations/deliveries/${id}/resend`, "POST", {}, organizationId); toast.success("It will be sent again within about a minute."); setVersion(value => value + 1); }
    catch (caught) { toast.error(message(caught, "It could not be sent again.")); }
    finally { setBusy(null); }
  }
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader><DialogTitle>Deliveries to {webhook.name}</DialogTitle><DialogDescription>The latest 30. History is kept for 30 days.</DialogDescription></DialogHeader>
    {error ? <div className="flex flex-col items-center gap-3 py-8 text-sm"><p role="alert" className="text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => setVersion(value => value + 1)}>Try again</Button></div>
      : !rows ? <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading deliveries…</p>
      : rows.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Nothing has been sent yet.</p>
      : <div className="overflow-x-auto rounded-lg border"><table className="w-full text-left text-xs"><thead className="border-b bg-muted/30 text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Event</th><th className="px-3 py-2 font-medium">Happened</th><th className="px-3 py-2 font-medium">Result</th><th className="px-3 py-2"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody className="divide-y">{rows.map(row => <tr key={row.id}><td className="px-3 py-2 font-medium">{eventLabel(row.event)}</td><td className="px-3 py-2 whitespace-nowrap">{formatLeadDate(row.eventAt, true)}</td>
          <td className="px-3 py-2"><span className="block">{DELIVERY_STATUS[row.status] ?? row.status}{row.attempts > 1 ? `, ${row.attempts} attempts` : ""}</span>
            {row.errorCode && <span className="block text-muted-foreground">{deliveryErrorLabel(row.errorCode)}.</span>}{row.nextAttemptAt && row.attempts > 0 && <span className="block text-muted-foreground">Next attempt {formatLeadDate(row.nextAttemptAt, true)}.</span>}</td>
          <td className="px-3 py-1.5 text-right">{row.status === "FAILED" && webhook.on && <Button variant="outline" size="xs" disabled={busy !== null} onClick={() => void resend(row.id)}>{busy === row.id ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}Send again</Button>}</td></tr>)}</tbody></table></div>}
  </DialogContent></Dialog>;
}

function statusLine(webhook: WebhookView) {
  if (!webhook.on) return `${OFF_REASON_LABELS[webhook.offReason ?? ""] ?? "Off"}.`;
  if (!webhook.creatorActive) return "Paused: the person it acts for is no longer an administrator. Switch it off and on to take it over.";
  if (webhook.failingSince) return `Failing since ${formatLeadDate(webhook.failingSince, true)}. ${deliveryErrorLabel(webhook.lastErrorCode)}.`;
  return webhook.lastDeliveredAt ? `Last delivery ${formatLeadDate(webhook.lastDeliveredAt, true)}.` : "Nothing sent yet.";
}

export function Webhooks({ webhooks, ready, organizationId, onChanged }: { webhooks: WebhookView[]; ready: boolean; organizationId: string; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [history, setHistory] = useState<WebhookView | null>(null);
  const [removing, setRemoving] = useState<WebhookView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  async function change(webhook: WebhookView, path: string, body: object, done: string) {
    setBusy(webhook.id);
    try { await leadRequest(`${PATH}/${webhook.id}/${path}`, "POST", body, organizationId); toast.success(done); setRemoving(null); onChanged(); }
    catch (caught) { toast.error(message(caught, "The change could not be saved.")); }
    finally { setBusy(null); }
  }
  return <section className="overflow-hidden rounded-lg border bg-card" aria-labelledby="webhooks-title">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
      <div><h2 id="webhooks-title" className="text-sm font-semibold">Webhooks</h2><p className="text-xs text-muted-foreground">Signed messages to other systems when a lead, contact, viewing, listing or deal changes. Zapier adds its own here.</p></div>
      <Button size="sm" variant="outline" onClick={() => setAdding(true)} disabled={!ready} data-testid="add-webhook"><Plus aria-hidden="true" />Add webhook</Button>
    </header>
    {!ready && <p role="note" className="border-b bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">Webhooks are not set up on this server yet. For the EstateOS administrator, missing: <code>INBOX_TOKEN_ENCRYPTION_KEY</code>.</p>}
    {webhooks.length === 0 ? <div className="flex flex-col items-center gap-2 px-6 py-10 text-center"><Webhook className="size-5 text-muted-foreground" aria-hidden="true" /><p className="text-sm text-muted-foreground">No webhooks yet.</p></div>
      : <ul className="divide-y">{webhooks.map(webhook => <li key={webhook.id} className="flex items-start gap-3 px-4 py-3" data-testid="webhook-row">
        <Switch className="mt-0.5" checked={webhook.on} disabled={busy !== null || (!webhook.on && webhook.offReason === "KEY_REVOKED")} aria-label={`${webhook.name} is ${webhook.on ? "on" : "off"}`}
          onCheckedChange={on => void change(webhook, "status", { on }, on ? "The webhook is on. Events from now on are sent." : "The webhook is off.")} />
        <div className="min-w-0 flex-1"><p className="text-sm font-medium">{webhook.name}{webhook.app && <span className="ml-2 text-xs font-normal text-muted-foreground">Added by the key {webhook.app}</span>}</p>
          <p className="truncate font-mono text-[11px] text-muted-foreground" title={webhook.url}>{webhook.url}</p>
          <p className="text-xs text-muted-foreground">{webhook.events.map(event => WEBHOOK_EVENT_LABELS[event]).join(", ")}</p>
          <p className={webhook.on && (webhook.failingSince || !webhook.creatorActive) ? "text-xs text-amber-800 dark:text-amber-300" : "text-xs text-muted-foreground"}>{statusLine(webhook)}</p></div>
        <DropdownMenu><DropdownMenuTrigger disabled={busy !== null} render={<Button variant="ghost" size="icon-sm" aria-label={`More for ${webhook.name}`} />}>{busy === webhook.id ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <MoreHorizontal aria-hidden="true" />}</DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44"><DropdownMenuItem onClick={() => setHistory(webhook)}><History aria-hidden="true" />Deliveries</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={() => setRemoving(webhook)}><Trash2 aria-hidden="true" />Remove</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      </li>)}</ul>}
    {adding && <AddWebhookDialog organizationId={organizationId} onClose={() => setAdding(false)} onCreated={onChanged} />}
    {history && <DeliveriesDialog webhook={history} organizationId={organizationId} onClose={() => { setHistory(null); onChanged(); }} />}
    <Dialog open={removing !== null} onOpenChange={open => { if (!open && busy === null) setRemoving(null); }}><DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle>Remove {removing?.name}?</DialogTitle><DialogDescription>EstateOS stops sending to this address and deletes its delivery history.{removing?.app ? " The app that added it no longer receives events." : ""}</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="outline" onClick={() => setRemoving(null)} disabled={busy !== null}>Cancel</Button><Button variant="destructive" disabled={busy !== null} onClick={() => removing && void change(removing, "remove", {}, "The webhook was removed.")}>Remove webhook</Button></DialogFooter>
    </DialogContent></Dialog>
  </section>;
}
