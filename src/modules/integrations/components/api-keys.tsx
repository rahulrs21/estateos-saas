"use client";

import { useState } from "react";
import { Ban, KeyRound, LoaderCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { leadRequest } from "@/modules/leads/client";
import { formatLeadDate, LeadFormMessage, selectClassName } from "@/modules/leads/components/lead-ui";
import { API_SCOPE_LABELS, API_SCOPES, KEY_EXPIRY_DAYS, type ApiScope } from "../model";
import type { ApiKeyView, KeyState } from "../server/settings";
import { StatePill } from "./apps-list";
import { SecretOnce } from "./secret-once";

const KEY_STATE: Record<KeyState, string> = { ACTIVE: "Active", EXPIRED: "Expired", REVOKED: "Revoked", CREATOR_INACTIVE: "Stopped" };

/** Asks for a name, permissions and an expiry, then shows the new key once. */
export function CreateKeyDialog({ preset, organizationId, onClose, onCreated }: { preset: { name: string; scopes: readonly ApiScope[] }; organizationId: string; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState(preset.name);
  const [scopes, setScopes] = useState<ApiScope[]>([...preset.scopes]);
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const result = await leadRequest<{ key: string }>("/api/settings/integrations/keys", "POST", { name, scopes, expiresInDays: expiry ? Number(expiry) : null }, organizationId);
      setCreated(result.key); onCreated();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The key could not be created."); }
    finally { setBusy(false); }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      {created ? <>
        <DialogHeader><DialogTitle>Copy the key now</DialogTitle><DialogDescription>EstateOS does not keep a copy, so it cannot be shown again. Paste it into the app you are connecting. Anyone who has it can use these permissions.</DialogDescription></DialogHeader>
        <SecretOnce value={created} label="API key" testId="new-api-key" />
        <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
      </> : <form onSubmit={submit} className="space-y-4">
        <DialogHeader><DialogTitle>New API key</DialogTitle><DialogDescription>A key lets one app use EstateOS for your company. It acts as you, and stops working if you are no longer an owner or administrator.</DialogDescription></DialogHeader>
        <div className="space-y-1.5"><Label htmlFor="key-name">Name</Label><Input id="key-name" value={name} onChange={event => setName(event.target.value)} maxLength={60} required minLength={2} placeholder="For example Zapier" autoComplete="off" /></div>
        <fieldset className="space-y-1.5"><legend className="text-sm font-medium">Permissions</legend>
          <div className="divide-y rounded-lg border">{API_SCOPES.map(scope => <label key={scope} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-muted/40">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={scopes.includes(scope)} onChange={event => setScopes(current => event.target.checked ? [...current, scope] : current.filter(item => item !== scope))} />
            <span><span className="block text-sm font-medium">{API_SCOPE_LABELS[scope].label}</span><span className="block text-xs text-muted-foreground">{API_SCOPE_LABELS[scope].description}</span></span>
          </label>)}</div>
        </fieldset>
        <div className="space-y-1.5"><Label htmlFor="key-expiry">Expires</Label><select id="key-expiry" className={selectClassName} value={expiry} onChange={event => setExpiry(event.target.value)}>
          <option value="">Never</option>{KEY_EXPIRY_DAYS.map(days => <option key={days} value={days}>{days === 365 ? "After 1 year" : `After ${days} days`}</option>)}</select></div>
        <LeadFormMessage message={error} />
        <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || !scopes.length} data-testid="create-key-submit">{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Create key</Button></DialogFooter>
      </form>}
    </DialogContent>
  </Dialog>;
}

export function ApiKeys({ keys, organizationId, onNew, onChanged }: { keys: ApiKeyView[]; organizationId: string; onNew: () => void; onChanged: () => void }) {
  const [revoking, setRevoking] = useState<ApiKeyView | null>(null);
  const [busy, setBusy] = useState(false);
  async function revoke(key: ApiKeyView) {
    setBusy(true);
    try {
      await leadRequest(`/api/settings/integrations/keys/${key.id}/revoke`, "POST", {}, organizationId);
      toast.success(`${key.name} was revoked.`); setRevoking(null); onChanged();
    } catch (caught) { toast.error(caught instanceof Error ? caught.message : "The key could not be revoked."); }
    finally { setBusy(false); }
  }
  return <section className="overflow-hidden rounded-lg border bg-card" aria-labelledby="api-keys-title">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
      <div><h2 id="api-keys-title" className="text-sm font-semibold">API keys</h2><p className="text-xs text-muted-foreground">Access for Zapier and your own tools. Use one key per app, so you can revoke it alone.</p></div>
      <Button size="sm" onClick={onNew} data-testid="new-key"><Plus aria-hidden="true" />New key</Button>
    </header>
    {keys.length === 0 ? <div className="flex flex-col items-center gap-2 px-6 py-10 text-center"><KeyRound className="size-5 text-muted-foreground" aria-hidden="true" /><p className="text-sm text-muted-foreground">No keys yet.</p></div>
      : <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b bg-muted/30 text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Permissions</th><th className="px-4 py-2 font-medium">Last used</th><th className="px-4 py-2 font-medium">Expires</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody className="divide-y">{keys.map(key => <tr key={key.id} data-testid="api-key-row">
          <td className="px-4 py-2.5"><span className="block text-sm font-medium">{key.name}</span><span className="block font-mono text-[11px] text-muted-foreground">{key.prefix}…</span><span className="block text-[11px] text-muted-foreground">{key.createdBy}, {formatLeadDate(key.createdAt)}</span></td>
          <td className="max-w-64 px-4 py-2.5 text-muted-foreground">{key.scopes.map(scope => API_SCOPE_LABELS[scope].label).join(", ")}</td>
          <td className="px-4 py-2.5 whitespace-nowrap">{key.lastUsedAt ? formatLeadDate(key.lastUsedAt, true) : "Never"}</td>
          <td className="px-4 py-2.5 whitespace-nowrap">{key.expiresAt ? formatLeadDate(key.expiresAt) : "Never"}</td>
          <td className="px-4 py-2.5"><StatePill state={key.state === "ACTIVE" ? "CONNECTED" : key.state === "CREATOR_INACTIVE" ? "ATTENTION" : "NOT_CONNECTED"} label={KEY_STATE[key.state]} />
            {key.state === "CREATOR_INACTIVE" && <span className="mt-1 block text-[11px] text-muted-foreground">Its creator is no longer an administrator.</span>}</td>
          <td className="px-4 py-2 text-right">{key.state !== "REVOKED" && <Button variant="ghost" size="xs" onClick={() => setRevoking(key)}><Ban aria-hidden="true" />Revoke</Button>}</td>
        </tr>)}</tbody></table></div>}
    <Dialog open={revoking !== null} onOpenChange={open => { if (!open && !busy) setRevoking(null); }}><DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle>Revoke {revoking?.name}?</DialogTitle><DialogDescription>Apps using this key stop working at once, and the webhooks they made are switched off. This cannot be undone.</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="outline" onClick={() => setRevoking(null)} disabled={busy}>Cancel</Button><Button variant="destructive" onClick={() => revoking && void revoke(revoking)} disabled={busy} data-testid="revoke-confirm">{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Revoke key</Button></DialogFooter>
    </DialogContent></Dialog>
  </section>;
}
