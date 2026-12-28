"use client";

import { useId, useState } from "react";
import { Copy, Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { communicationsSend, errorMessage } from "@/modules/communications/client";
import { AppLogo } from "@/modules/integrations/components/app-logo";
import { LeadField } from "@/modules/leads/components/lead-ui";
import { FormDialog, text } from "./settings-ui";

/*
 * Connecting a WhatsApp number through an ordinary Gupshup account (Phase 8E; docs/CHANNEL_ADAPTERS.md#gupshup).
 * The company creates its own app in Gupshup and enters four values here; the API key is write-only.
 */

type GupshupConnection = {displayName: string; externalAccountReference: string | null; businessAccountReference: string | null; senderNumber: string | null};

export const gupshupBody = (form: FormData) => ({displayName: text(form, "displayName"), appName: text(form, "appName"), appId: text(form, "appId"), senderNumber: text(form, "senderNumber"), apiKey: text(form, "apiKey") || null});

export function GupshupFields({connection}: {connection?: GupshupConnection}) {
  const prefix = useId();
  return <>
    <LeadField id={`${prefix}-name`} label="Name" hint="How your team sees this channel."><Input id={`${prefix}-name`} name="displayName" required minLength={2} maxLength={80} defaultValue={connection?.displayName ?? ""} placeholder="Sales WhatsApp" /></LeadField>
    <LeadField id={`${prefix}-number`} label="WhatsApp number" hint="The number your Gupshup app sends from, in international format.">
      <Input id={`${prefix}-number`} name="senderNumber" required maxLength={32} inputMode="tel" autoComplete="off" defaultValue={connection?.senderNumber ?? ""} placeholder="+971 50 123 4567" /></LeadField>
    <LeadField id={`${prefix}-app`} label="App name" hint="Exactly as Gupshup shows it, including capital letters.">
      <Input id={`${prefix}-app`} name="appName" required minLength={3} maxLength={60} autoComplete="off" spellCheck={false} defaultValue={connection?.externalAccountReference ?? ""} /></LeadField>
    <LeadField id={`${prefix}-app-id`} label="App ID" hint="In Gupshup, open your app → Settings. Not secret.">
      <Input id={`${prefix}-app-id`} name="appId" required maxLength={36} autoComplete="off" spellCheck={false} defaultValue={connection?.businessAccountReference ?? ""} placeholder="0a6f5e4d-1234-4c8b-9f21-7d3e5a9b1c40" /></LeadField>
    <LeadField id={`${prefix}-key`} label="App API Key" hint={connection ? "A new key also makes a new webhook address; the old address stops working." : "In Gupshup, open your app → Settings. EstateOS encrypts it and never shows it again."}>
      <Input id={`${prefix}-key`} name="apiKey" type="password" required={!connection} maxLength={2048} autoComplete="off" spellCheck={false} data-testid="gupshup-api-key"
        placeholder={connection ? "Saved (encrypted). Leave empty to keep it." : "Paste the App API Key"} /></LeadField>
  </>;
}

export function ConnectGupshup({send}: {send: (path: string, method: "POST" | "PUT", body: unknown, success: string) => Promise<boolean>}) {
  return <FormDialog trigger={<><AppLogo id="gupshup" className="size-5 rounded-md [&_img]:size-4" />Connect Gupshup</>} title="Connect a Gupshup number" submitLabel="Add channel"
    description="Use this if your WhatsApp number is with Gupshup. You need a Gupshup account with an app that is live."
    onSubmit={form => send("/api/inbox/connections", "POST", {provider: "GUPSHUP", ...gupshupBody(form)}, "Gupshup channel added. Select Check connection next.")}>
    <ul className="list-disc space-y-1 rounded-lg border bg-muted/40 py-2.5 pl-8 pr-3 text-xs leading-5 text-muted-foreground" data-testid="gupshup-limits">
      <li>Not tested with a live Gupshup account yet. Try it with a test number first.</li>
      <li>You can receive files, but only send text and text templates.</li>
      <li>Gupshup does not sign its messages. EstateOS trusts them by a secret webhook address, so keep that address private.</li>
    </ul>
    <GupshupFields />
  </FormDialog>;
}

/** The secret webhook address, fetched only when an administrator asks for it. */
export function GupshupWebhookAddress({organizationId, connectionId}: {organizationId: string; connectionId: string}) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function show() {
    setBusy(true);
    try { setUrl((await communicationsSend<{url: string}>(`/api/inbox/connections/${connectionId}/webhook-address`, organizationId, "POST", {})).url); }
    catch (problem) { toast.error(errorMessage(problem, "The webhook address could not be shown.")); }
    finally { setBusy(false); }
  }
  if (!url) return <Button variant="outline" size="sm" disabled={busy} onClick={() => void show()}><Eye aria-hidden="true" />{busy ? "Loading…" : "Show webhook address"}</Button>;
  return <div className="space-y-1 rounded-lg border p-2.5 text-xs" data-testid="gupshup-webhook-address">
    <p className="flex items-start gap-2"><code className="min-w-0 break-all">{url}</code>
      <Button variant="ghost" size="icon-sm" aria-label="Copy webhook address" onClick={() => void navigator.clipboard?.writeText(url).then(() => toast.success("Webhook address copied."), () => toast.error("Copy it by hand."))}><Copy aria-hidden="true" /></Button></p>
    <p className="text-muted-foreground">Keep it private: anyone who has it could send messages into this inbox. In Gupshup, open your app → Webhooks, add this address and choose the Gupshup format (v2).
      <Button variant="link" size="sm" className="h-auto px-1 py-0 text-xs" onClick={() => setUrl(null)}>Hide</Button></p>
  </div>;
}
