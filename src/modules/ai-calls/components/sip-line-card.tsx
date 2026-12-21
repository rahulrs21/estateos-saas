"use client";

import { useId, useState, type FormEvent } from "react";
import { CheckCircle2, PhoneCall, PlugZap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { communicationsSend, errorMessage } from "@/modules/communications/client";
import { SettingsCard } from "@/modules/communications/components/settings-ui";
import { displayNumber } from "@/modules/communications/phone";
import { LeadField, LeadFormMessage, selectClassName } from "@/modules/leads/components/lead-ui";
import { isTwilioSipServer, normalizeSipServer, normalizeUaeLineNumber, SIP_TRANSPORTS, TWILIO_SIP_MESSAGE } from "../sip-line";
import type { getAiCallSettingsView } from "../server/settings";

type View = Awaited<ReturnType<typeof getAiCallSettingsView>>;
type Connected = View & {connected: {lineId: string; phoneNumber: string; reconnected: boolean}};

const LINE_STATUS: Record<string, string> = {PENDING: "Pending", ACTIVE: "Active", DISABLED: "Disabled"};

/**
 * "Your calling line": the number AI calls show, and one form to connect the company's own UAE SIP line
 * (from du or e&). The password goes to the server once, for the AI calling service; it is not kept here.
 */
export function SipLineCard({view, organizationId, onConnected, testCallAnchor}: {view: View; organizationId: string; onConnected: (view: View) => void; testCallAnchor: string}) {
  const [open, setOpen] = useState(false);
  const line = view.lines.find(item => item.id === view.settings.phoneLineId) ?? null;
  const uae = Boolean(line && normalizeUaeLineNumber(line.phoneNumber));
  const connection = view.connections.find(item => item.id === view.settings.providerConnectionId) ?? view.connections.find(item => item.status === "VERIFIED") ?? null;
  const ready = connection?.status === "VERIFIED";

  return <SettingsCard title={<>Your calling line {line ? <Badge variant={line.status === "ACTIVE" ? "secondary" : "outline"}>{LINE_STATUS[line.status] ?? line.status}</Badge> : <Badge variant="outline">Not connected</Badge>}</>}
    description="The number clients see when the AI assistant calls. Use a UAE number registered to your company, connected through your carrier's SIP line."
    action={ready ? <Button size="sm" variant={uae ? "outline" : "default"} onClick={() => setOpen(true)}><PlugZap aria-hidden="true" />{uae ? "Update line details" : "Connect your UAE line"}</Button> : null}>
    <div className="space-y-3 py-5">
      {line ? <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <div><p className="text-xs text-muted-foreground">Calls show</p><p className="font-medium tabular-nums">{displayNumber(line.phoneNumber)}</p></div>
        <div><p className="text-xs text-muted-foreground">Number type</p><p className="font-medium">{uae ? "UAE number" : "Not a UAE number (testing only)"}</p></div>
        <div><p className="text-xs text-muted-foreground">Registration</p><p className="font-medium">{line.registered ? "Confirmed" : "Not confirmed"}</p></div>
      </div> : <p className="text-sm text-muted-foreground">No calling line yet. Connect your UAE line to start.</p>}
      {!uae && <ol className="grid gap-px overflow-hidden rounded-lg border bg-border text-sm sm:grid-cols-3">
        {[
          ["Order a SIP line", "Ask du or e& for a business SIP trunk with outbound calls to UAE mobiles, on a number registered to your company."],
          ["Copy four details", "From their welcome email: the number, the SIP server, the username and the password."],
          ["Connect and test", "Enter them here. EstateOS connects the line in about a minute; then place a test call to your phone."],
        ].map(([title, body], index) => <li key={title} className="space-y-1 bg-card p-3.5">
          <p className="flex items-center gap-2 font-medium"><span className="flex size-5 items-center justify-center rounded-full border text-[11px] tabular-nums text-muted-foreground">{index + 1}</span>{title}</p>
          <p className="text-xs leading-5 text-muted-foreground">{body}</p></li>)}
      </ol>}
      {!ready && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">AI calling is not set up for your company yet. Contact EstateOS support to switch it on, then connect your line here.</p>}
    </div>
    <SipLineDialog open={open} onOpenChange={setOpen} organizationId={organizationId} initialNumber={uae && line ? line.phoneNumber : ""} testCallAnchor={testCallAnchor}
      onConnected={result => { onConnected(result); }} />
  </SettingsCard>;
}

function SipLineDialog({open, onOpenChange, organizationId, initialNumber, onConnected, testCallAnchor}: {
  open: boolean; onOpenChange: (open: boolean) => void; organizationId: string; initialNumber: string; onConnected: (view: View) => void; testCallAnchor: string;
}) {
  const prefix = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Connected["connected"] | null>(null);
  const [number, setNumber] = useState(initialNumber);
  const [server, setServer] = useState("");
  const numberProblem = number && !normalizeUaeLineNumber(number) ? "Use the UAE number with +971, for example +971 4 123 4567." : "";
  const serverProblem = !server ? "" : !normalizeSipServer(server) ? "Use the server name from your carrier, for example sip.example.ae or sip.example.ae:5060."
    : isTwilioSipServer(server) ? TWILIO_SIP_MESSAGE : "";

  function close(value: boolean) {
    if (pending) return;
    onOpenChange(value);
    if (!value) { setError(""); setDone(null); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(""); setPending(true);
    try {
      const result = await communicationsSend<Connected>("/api/communications/ai-calls/sip-line", organizationId, "POST", {
        phoneNumber: number, sipServer: server, username: String(form.get("username") ?? ""), password: String(form.get("password") ?? ""),
        transport: String(form.get("transport") ?? "TCP"), registered: form.get("registered") === "on",
      }, "The line could not be connected.");
      // The form (and the password typed into it) is replaced by the confirmation; nothing keeps the password.
      setDone(result.connected);
      onConnected(result);
      toast.success(result.connected.reconnected ? "Line details updated." : "UAE line connected.");
    } catch (problem) { setError(errorMessage(problem, "The line could not be connected.")); }
    finally { setPending(false); }
  }

  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader><DialogTitle>{done ? "Line connected" : "Connect your UAE line"}</DialogTitle>
        <DialogDescription>{done ? "AI calls now show this number." : "Enter the details from your carrier's SIP trunk email (du or e&). It takes about a minute."}</DialogDescription></DialogHeader>
      {done ? <div className="space-y-4">
        <p className="flex items-center gap-2 rounded-lg border border-emerald-600/30 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />{displayNumber(done.phoneNumber)} is active and set as your AI calling line.</p>
        <p className="text-sm text-muted-foreground">Check it now: place a test call to your own phone. If it does not ring, check the SIP details with your carrier.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => close(false)}>Done</Button>
          <Button onClick={() => { close(false); window.setTimeout(() => document.getElementById(testCallAnchor)?.scrollIntoView({behavior: "smooth", block: "start"}), 150); }}>
            <PhoneCall aria-hidden="true" />Place a test call</Button>
        </div>
      </div>
        : <form onSubmit={submit} className="space-y-4" autoComplete="off"><fieldset disabled={pending} className="space-y-4">
          <LeadField id={`${prefix}-number`} label="UAE phone number" error={numberProblem} hint="The number on the SIP line, registered to your company.">
            <Input id={`${prefix}-number`} required value={number} onChange={event => setNumber(event.target.value)} placeholder="+971 4 123 4567" inputMode="tel" autoComplete="off" aria-invalid={Boolean(numberProblem)} /></LeadField>
          <LeadField id={`${prefix}-server`} label="SIP server" error={serverProblem} hint="From your du or e& SIP trunk email, where it is called SIP server, proxy, registrar or domain.">
            <Input id={`${prefix}-server`} required value={server} onChange={event => setServer(event.target.value)} placeholder="sip.example.ae" autoComplete="off" spellCheck={false} aria-invalid={Boolean(serverProblem)} /></LeadField>
          <div className="grid gap-4 sm:grid-cols-2">
            <LeadField id={`${prefix}-username`} label="SIP username">
              <Input id={`${prefix}-username`} name="username" required maxLength={128} autoComplete="off" spellCheck={false} /></LeadField>
            <LeadField id={`${prefix}-password`} label="SIP password" hint="Sent once to connect the line; EstateOS does not store it.">
              <Input id={`${prefix}-password`} name="password" type="password" required maxLength={128} autoComplete="new-password" /></LeadField>
          </div>
          <details className="rounded-lg border px-3 py-2 text-sm"><summary className="cursor-pointer font-medium">Advanced</summary>
            <div className="pt-3"><LeadField id={`${prefix}-transport`} label="Transport" hint="Leave on TCP unless your carrier says TLS or UDP.">
              <select id={`${prefix}-transport`} name="transport" defaultValue="TCP" className={selectClassName}>{SIP_TRANSPORTS.map(item => <option key={item} value={item}>{item}</option>)}</select></LeadField></div>
          </details>
          <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="registered" required className="mt-0.5 size-4 accent-primary" />
            <span>This number is registered to our company&apos;s trade licence, and we may use it to call clients about their enquiries.</span></label>
          <LeadFormMessage message={error} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => close(false)}>Cancel</Button>
            <Button type="submit" disabled={Boolean(numberProblem || serverProblem)}><PlugZap aria-hidden="true" />{pending ? "Connecting…" : "Connect line"}</Button>
          </div>
        </fieldset></form>}
    </DialogContent>
  </Dialog>;
}
