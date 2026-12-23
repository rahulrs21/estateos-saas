"use client";

import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bot, Check, Copy, PhoneCall, PhoneOff, Plus, RefreshCw, Scale, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatLeadDate, LeadField, LeadFormMessage, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { AiCallSettingsSection } from "@/modules/ai-calls/components/ai-call-settings";
import { cn } from "@/lib/utils";
import { communicationsGet, communicationsSend, errorMessage } from "../client";
import type { CommunicationRules } from "../compliance";
import { SUPPRESSION_REASON_LABELS, SUPPRESSION_REASONS } from "../model";
import { displayNumber } from "../phone";
import type { providerSettings } from "../server/providers";
import type { getCommunicationSettings, listSuppressions } from "../server/settings";
import { SettingsCard, SettingsEmpty, SettingsNav, SettingsRow, SwitchField, type SettingsNavItem } from "./settings-ui";

type SettingsView = Awaited<ReturnType<typeof getCommunicationSettings>>;
type ProvidersView = Awaited<ReturnType<typeof providerSettings>>;
type SuppressionsView = Awaited<ReturnType<typeof listSuppressions>>;
type Send = (path: string, method: "POST" | "PUT", body: unknown, success: string) => Promise<boolean>;

const STATUS_LABELS: Record<string, string> = {NOT_CONFIGURED: "Not configured", CONFIGURED: "Not verified", VERIFIED: "Verified", DISABLED: "Disabled", ERROR: "Verification failed"};
const LINE_STATUS: Record<string, string> = {PENDING: "Pending", ACTIVE: "Active", DISABLED: "Disabled"};
/** Where a do-not-call entry came from; anything else was added by an owner or administrator. */
const SOURCE_LABELS: Record<string, string> = {CALL_OUTCOME: "From a call outcome", AI_CALL: "From an AI call", DNCR_CHECK: "Registry check"};
const PURPOSES: Record<string, string> = {SALES: "Sales calls", SUPPORT: "Customer service", MARKETING: "Marketing calls", VOICE_ASSISTANT: "Voice assistant / AI calling agent"};

/** A dialog with a form whose values are sent as JSON. */
function FormDialog({trigger, title, description, submitLabel, children, onSubmit}: {trigger: ReactNode; title: string; description: string; submitLabel: string; children: ReactNode; onSubmit: (form: FormData) => Promise<boolean>}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    try { if (await onSubmit(new FormData(event.currentTarget))) setOpen(false); }
    catch (problem) { setError(errorMessage(problem, "The change could not be saved.")); }
    finally { setPending(false); }
  }
  return <Dialog open={open} onOpenChange={value => { if (!pending) { setOpen(value); setError(""); } }}>
    <DialogTrigger render={<Button variant="outline" size="sm" />}>{trigger}</DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="space-y-4"><fieldset disabled={pending} className="space-y-4">{children}<Button type="submit">{pending ? "Saving…" : submitLabel}</Button></fieldset><LeadFormMessage message={error} /></form>
    </DialogContent>
  </Dialog>;
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const number = (form: FormData, name: string) => Number(text(form, name));

function RulesSection({settings, send}: {settings: SettingsView; send: Send}) {
  const prefix = useId();
  const rules: CommunicationRules = settings.rules;
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [marketing, setMarketing] = useState(rules.telemarketingEnabled);
  const [recording, setRecording] = useState(rules.recordingEnabled);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      await send("/api/communications/settings", "PUT", {
        expectedRevision: settings.revision, timeZone: text(form, "timeZone"), callingWindowStart: text(form, "callingWindowStart"), callingWindowEnd: text(form, "callingWindowEnd"),
        maxCallsPerContactPerDay: number(form, "maxCallsPerContactPerDay"), telemarketingEnabled: form.get("telemarketingEnabled") === "on", telemarketingApprovalReference: text(form, "telemarketingApprovalReference") || null,
        marketingWindowStart: text(form, "marketingWindowStart"), marketingWindowEnd: text(form, "marketingWindowEnd"), marketingMaxCallsPerDay: number(form, "marketingMaxCallsPerDay"),
        marketingMaxUnansweredPerWeek: number(form, "marketingMaxUnansweredPerWeek"), allowedCallingCodes: text(form, "allowedCallingCodes"), maxConcurrentLiveCalls: number(form, "maxConcurrentLiveCalls"),
        maxLiveCallsPerAgentPerDay: number(form, "maxLiveCallsPerAgentPerDay"), recordingEnabled: form.get("recordingEnabled") === "on", recordingNoticeText: text(form, "recordingNoticeText") || null, recordingLegalBasis: text(form, "recordingLegalBasis") || null,
        retentionDays: number(form, "retentionDays"), aiAnalysisEnabled: form.get("aiAnalysisEnabled") === "on",
      }, "Calling rules saved.");
    } catch (problem) { setError(errorMessage(problem, "The rules could not be saved.")); }
    finally { setPending(false); }
  }
  const disabled = !settings.canManage;
  const field = (name: keyof CommunicationRules, label: string, props: Record<string, unknown> = {}, hint?: string) => <LeadField id={`${prefix}-${name}`} label={label} hint={hint}>
    <Input id={`${prefix}-${name}`} name={name} defaultValue={String(rules[name] ?? "")} disabled={disabled} {...props} /></LeadField>;
  const saved = settings.updatedAt ? `Last saved ${formatLeadDate(settings.updatedAt, true)}${settings.updatedBy ? ` by ${settings.updatedBy}` : ""}.` : "Defaults in use, not saved yet.";

  return <form onSubmit={submit}><fieldset disabled={pending || disabled} className="contents">
    <SettingsCard title="Calling rules" description={<>Checked on the server before every call, including AI follow-up calls. Live calls that break a rule are refused; manually logged calls are saved with a warning.</>}
      footer={<>
        <span className="mr-auto text-xs text-muted-foreground">{saved} These checks are not legal advice.</span>
        {settings.canManage && <Button type="submit">{pending ? "Saving…" : "Save calling rules"}</Button>}
      </>}>
      <SettingsRow title="Calling hours" description="Company policy for every call. AI follow-up calls wait for these hours too.">
        <div className="grid gap-4 sm:grid-cols-3">
          {field("timeZone", "Timezone")}
          {field("callingWindowStart", "From", {type: "time"})}
          {field("callingWindowEnd", "Until", {type: "time"})}
        </div>
      </SettingsRow>
      <SettingsRow title="Limits" description="Protect customers and your numbers from too many calls.">
        <div className="grid gap-4 sm:grid-cols-3">
          {field("maxCallsPerContactPerDay", "Calls per number per day", {type: "number", min: 1, max: 10})}
          {field("maxConcurrentLiveCalls", "Simultaneous live calls", {type: "number", min: 1, max: 50})}
          {field("maxLiveCallsPerAgentPerDay", "Live calls per agent per day", {type: "number", min: 1, max: 500})}
        </div>
      </SettingsRow>
      <SettingsRow title="Numbers and records" description="Which countries may be called and how long call details are kept.">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("allowedCallingCodes", "Allowed calling codes", {}, "Without +, separated by commas. For example 971.")}
          {field("retentionDays", "Keep call details (days)", {type: "number", min: 1, max: 3650})}
        </div>
      </SettingsRow>
      <SettingsRow title="Marketing calls" description="UAE telemarketing rules: 09:00-18:00, one call a day and two unanswered a week per number.">
        <SwitchField id={`${prefix}-marketing`} name="telemarketingEnabled" checked={marketing} onChange={event => setMarketing(event.target.checked)} disabled={disabled}
          label="Our company may make marketing calls" description="Turn on only when your TDRA telemarketing approval is in place." />
        <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", !marketing && "hidden")}>
          {field("telemarketingApprovalReference", "TDRA approval reference")}
          {field("marketingWindowStart", "Marketing from", {type: "time", min: "09:00", max: "18:00"})}
          {field("marketingWindowEnd", "Marketing until", {type: "time", min: "09:00", max: "18:00"})}
          {field("marketingMaxCallsPerDay", "Marketing calls per day", {type: "number", min: 0, max: 1})}
          {field("marketingMaxUnansweredPerWeek", "Unanswered per week", {type: "number", min: 0, max: 2})}
        </div>
      </SettingsRow>
      <SettingsRow title="Recordings and transcripts" description="EstateOS never records calls itself. Agents upload what your approved phone or transcription service produced.">
        <SwitchField id={`${prefix}-recording`} name="recordingEnabled" checked={recording} onChange={event => setRecording(event.target.checked)} disabled={disabled}
          label="Agents may add recordings and transcripts" description="Only after recording the customer's notice or consent on the call. Files are private, every access is logged, and they are deleted after the retention period." />
        <div className={cn("grid gap-4", !recording && "hidden")}>
          <LeadField id={`${prefix}-notice`} label="Notice read to callers" hint="At least 20 characters. Copied into each call's consent record.">
            <textarea id={`${prefix}-notice`} name="recordingNoticeText" maxLength={1000} className={textareaClassName} defaultValue={settings.recordingNoticeText ?? ""} disabled={disabled} placeholder="This call may be recorded and transcribed for quality and record keeping. Tell us if you prefer not to be recorded." /></LeadField>
          <LeadField id={`${prefix}-basis`} label="Legal basis" hint="For example: the customer's consent. Confirm it with your legal adviser.">
            <Input id={`${prefix}-basis`} name="recordingLegalBasis" maxLength={500} defaultValue={settings.recordingLegalBasis ?? ""} disabled={disabled} /></LeadField>
        </div>
      </SettingsRow>
      <SettingsRow title="Claude call summaries" description="Uses your company's AI allowance.">
        <SwitchField id={`${prefix}-analysis`} name="aiAnalysisEnabled" defaultChecked={rules.aiAnalysisEnabled} disabled={disabled}
          label="Agents may ask Claude to summarise a call"
          description="Phone numbers, emails and names are removed before anything is sent to Anthropic. Summaries are drafts: every point quotes the call, and nothing changes customer records without a person." />
      </SettingsRow>
    </SettingsCard>
    <div className="mt-3"><LeadFormMessage message={error} /></div>
  </fieldset></form>;
}

function Requirement({done, children}: {done: boolean; children: ReactNode}) {
  return <li className="flex items-start gap-2.5 py-2 text-sm">
    {done ? <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-3" aria-hidden="true" /></span>
      : <ShieldAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
    <span className="min-w-0">{children}<span className="sr-only">{done ? " (done)" : " (to do)"}</span></span>
  </li>;
}

function LiveCallingSection({view, send}: {view: ProvidersView; send: Send}) {
  const {attestation} = view;
  const verified = view.connections.some(connection => connection.connectionStatus === "VERIFIED" && connection.capabilities.outboundCalls);
  const activeLines = view.lines.filter(line => line.status === "ACTIVE" && line.linePurpose !== "VOICE_ASSISTANT").length;
  const https = view.publicOrigin.startsWith("https://");
  const done = [verified, activeLines > 0, attestation.current, https].filter(Boolean).length;
  return <SettingsCard title={<>Agent live calling <Badge variant={done === 4 ? "secondary" : "outline"}>{done === 4 ? "Ready" : `${done} of 4`}</Badge></>}
    description="EstateOS places agents' calls only when all of these are in place. Until then agents log the calls they make on their approved phone service. AI follow-up calls have their own checklist.">
    <ul className="divide-y py-2">
      <Requirement done={verified}>A verified provider connection that can place calls</Requirement>
      <Requirement done={activeLines > 0}>Active company lines registered to the company <span className="text-muted-foreground">({activeLines})</span></Requirement>
      <Requirement done={attestation.current}>Confirmation by an owner or administrator{" "}
        <span className="text-muted-foreground">({attestation.current ? `given ${formatLeadDate(attestation.attestedAt, true)}${attestation.attestedBy ? ` by ${attestation.attestedBy}` : ""}` : attestation.attestedAt ? "outdated: the statement changed" : "not given"})</span></Requirement>
      <Requirement done={https}>A public HTTPS address for provider updates <span className="break-all text-muted-foreground">({https ? view.publicOrigin : "not configured: local or HTTP address"})</span></Requirement>
    </ul>
    <div className="space-y-3 border-t py-4">
      <blockquote className="rounded-lg border-l-4 bg-muted/40 p-3 text-xs leading-5 text-muted-foreground">{attestation.statement}</blockquote>
      <div className="flex flex-wrap items-center gap-2">
        {!attestation.current && <Button size="sm" disabled={!attestation.settingsSaved} onClick={() => void send("/api/communications/attestation", "POST", {confirm: true, version: attestation.version}, "Live-calling arrangements confirmed.")}>I confirm this statement</Button>}
        {attestation.attestedAt && <Button size="sm" variant="outline" onClick={() => void send("/api/communications/attestation/revoke", "POST", {}, "Confirmation withdrawn. Live calling is off.")}>Withdraw confirmation</Button>}
        {!attestation.settingsSaved && <span className="text-xs text-muted-foreground">Save the calling rules first.</span>}
      </div>
    </div>
  </SettingsCard>;
}

function ConnectionFields({view, connection}: {view: ProvidersView; connection?: ProvidersView["connections"][number]}) {
  const prefix = useId();
  return <>
    {!connection && <LeadField id={`${prefix}-type`} label="Provider"><select id={`${prefix}-type`} name="providerType" className={selectClassName}>{view.providers.map(provider => <option key={provider.type} value={provider.type}>{provider.label}</option>)}</select></LeadField>}
    <LeadField id={`${prefix}-name`} label="Name"><Input id={`${prefix}-name`} name="displayName" required minLength={2} maxLength={80} defaultValue={connection?.displayName ?? ""} placeholder="Main Twilio account" /></LeadField>
    <LeadField id={`${prefix}-account`} label="Provider account identifier" hint={connection ? connection.label : "For example the Twilio Account SID or the Retell agent ID. Not secret."}><Input id={`${prefix}-account`} name="externalAccountId" maxLength={80} defaultValue={connection?.externalAccountId ?? ""} autoComplete="off" /></LeadField>
    <LeadField id={`${prefix}-secret`} label="Server secret name" hint="The NAME of the server environment variable or Secret Manager secret holding the credential, for example COMMS_TWILIO_AUTH_TOKEN. Never paste the credential itself."><Input id={`${prefix}-secret`} name="secretRef" maxLength={80} defaultValue={connection?.secretRef ?? ""} autoComplete="off" pattern="COMMS_[A-Z0-9_]{3,60}" /></LeadField>
  </>;
}

function Detail({label, children}: {label: string; children: ReactNode}) {
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="truncate text-sm">{children}</dd></div>;
}

function ProvidersSection({view, send}: {view: ProvidersView; send: Send}) {
  const copy = (value: string) => { void navigator.clipboard?.writeText(value).then(() => toast.success("Webhook address copied.")); };
  return <SettingsCard title="Calling providers" description="Connections to approved providers. Credentials stay on the server; EstateOS stores only the secret's name. Any change needs a new verification."
    action={<FormDialog trigger={<><Plus aria-hidden="true" />Add connection</>} title="Add a provider connection" description="Saving does not contact the provider. Check the connection afterwards." submitLabel="Add connection"
      onSubmit={form => send("/api/communications/providers", "POST", {providerType: text(form, "providerType"), displayName: text(form, "displayName"), externalAccountId: text(form, "externalAccountId") || null, secretRef: text(form, "secretRef") || null}, "Connection added.")}>
      <ConnectionFields view={view} /></FormDialog>}>
    {!view.connections.length ? <SettingsEmpty>No provider is connected. Live calling stays off; agents log their calls manually.</SettingsEmpty>
      : <ul className="divide-y">{view.connections.map(connection => <li key={connection.id} className="space-y-3 py-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><p className="text-sm font-medium">{connection.displayName}</p><p className="text-xs text-muted-foreground">{connection.label}</p></div>
          <div className="flex flex-wrap items-center gap-1.5"><Badge variant={connection.connectionStatus === "VERIFIED" ? "secondary" : connection.connectionStatus === "ERROR" ? "destructive" : "outline"}>{STATUS_LABELS[connection.connectionStatus] ?? connection.connectionStatus}</Badge>
            <Badge variant="outline">{connection.secretAvailable ? "Secret set on server" : "Secret not set on server"}</Badge></div>
        </div>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">
          <Detail label="Account">{connection.externalAccountId ?? "Not set"}</Detail>
          <Detail label="Secret name">{connection.secretRef ?? "Not set"}</Detail>
          <Detail label="Last provider update">{connection.lastWebhookAt ? formatLeadDate(connection.lastWebhookAt, true) : "None yet"}</Detail>
        </dl>
        {connection.verificationNote && <p className="text-xs text-muted-foreground">Last check{connection.verifiedAt ? ` (${formatLeadDate(connection.verifiedAt, true)})` : ""}: {connection.verificationNote}</p>}
        {connection.webhookUrl && <div className="flex items-center gap-2 rounded-lg border bg-muted/30 py-1 pr-1 pl-3 text-xs"><span className="shrink-0 text-muted-foreground">Webhook</span>
          <code className="min-w-0 flex-1 truncate">{connection.webhookUrl}</code>
          <Button variant="ghost" size="sm" onClick={() => copy(connection.webhookUrl!)} aria-label="Copy webhook address"><Copy aria-hidden="true" /></Button></div>}
        {!connection.capabilities.verifiedWebhooks && <p className="text-xs text-muted-foreground">EstateOS has no verified integration for this provider yet: it accepts no webhooks and places no calls.</p>}
        {connection.providerType === "RETELL" && <p className="text-xs text-muted-foreground">Retell places the AI follow-up calls and runs the voice assistant tests. Choose it under AI follow-up calls; real AI calls start only when that checklist is complete.</p>}
        <div className="flex flex-wrap gap-2">
          <FormDialog trigger="Edit" title="Edit connection" description="Changing the details returns the connection to not verified." submitLabel="Save"
            onSubmit={form => send(`/api/communications/providers/${connection.id}`, "PUT", {expectedRevision: connection.revision, providerType: connection.providerType, displayName: text(form, "displayName"), externalAccountId: text(form, "externalAccountId") || null, secretRef: text(form, "secretRef") || null}, "Connection saved.")}>
            <ConnectionFields view={view} connection={connection} /></FormDialog>
          {connection.connectionStatus !== "DISABLED" && connection.connectionStatus !== "NOT_CONFIGURED" && connection.capabilities.verifiedWebhooks &&
            <Button variant="outline" size="sm" onClick={() => void send(`/api/communications/providers/${connection.id}/verify`, "POST", {expectedRevision: connection.revision}, "Connection checked.")}>Check connection</Button>}
          <Button variant="outline" size="sm" onClick={() => void send(`/api/communications/providers/${connection.id}/enabled`, "POST", {expectedRevision: connection.revision, enabled: connection.connectionStatus === "DISABLED"}, connection.connectionStatus === "DISABLED" ? "Connection enabled; check it again." : "Connection disabled.")}>{connection.connectionStatus === "DISABLED" ? "Enable" : "Disable"}</Button>
        </div>
      </li>)}</ul>}
  </SettingsCard>;
}

function LineFields({view, line}: {view: ProvidersView; line?: ProvidersView["lines"][number]}) {
  const prefix = useId();
  return <>
    {!line && <LeadField id={`${prefix}-connection`} label="Provider connection"><select id={`${prefix}-connection`} name="providerConnectionId" className={selectClassName} required>{view.connections.map(connection => <option key={connection.id} value={connection.id}>{connection.displayName}</option>)}</select></LeadField>}
    {!line && <LeadField id={`${prefix}-number`} label="Company number" hint="Registered to your company's commercial licence, with its country code."><Input id={`${prefix}-number`} name="phoneNumber" required placeholder="+971 4 123 4567" /></LeadField>}
    <LeadField id={`${prefix}-name`} label="Label (optional)"><Input id={`${prefix}-name`} name="displayName" maxLength={80} defaultValue={line?.displayName ?? ""} /></LeadField>
    <LeadField id={`${prefix}-purpose`} label="Used for"><select id={`${prefix}-purpose`} name="linePurpose" className={selectClassName} defaultValue={line?.linePurpose ?? "SALES"}>{Object.entries(PURPOSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></LeadField>
    <LeadField id={`${prefix}-member`} label="Assigned member"><select id={`${prefix}-member`} name="assignedMembershipId" className={selectClassName} defaultValue={line?.assignedMembershipId ?? ""}><option value="">Not assigned</option>{view.members.map(member => <option key={member.id} value={member.id}>{member.userProfile?.displayName || member.email}</option>)}</select></LeadField>
    <LeadField id={`${prefix}-forward`} label="Ring the member on" hint="The member's own phone. EstateOS rings it first, then connects the customer."><Input id={`${prefix}-forward`} name="forwardToNumber" defaultValue={line?.forwardToNumber ?? ""} placeholder="+971 50 123 4567" /></LeadField>
  </>;
}

function LinesSection({view, send}: {view: ProvidersView; send: Send}) {
  const lineBody = (form: FormData) => ({displayName: text(form, "displayName") || null, linePurpose: text(form, "linePurpose"), assignedMembershipId: text(form, "assignedMembershipId") || null, forwardToNumber: text(form, "forwardToNumber") || null});
  return <SettingsCard title="Company lines" description="Numbers your agents and the AI assistant call from. A line is used only after an owner or administrator confirms it is registered to the company and activates it."
    action={view.connections.length > 0 && <FormDialog trigger={<><Plus aria-hidden="true" />Add line</>} title="Add a company line" description="The number must already exist on the provider account." submitLabel="Add line"
      onSubmit={form => send("/api/communications/lines", "POST", {providerConnectionId: text(form, "providerConnectionId"), phoneNumber: text(form, "phoneNumber"), ...lineBody(form)}, "Line added.")}><LineFields view={view} /></FormDialog>}>
    {!view.lines.length ? <SettingsEmpty>{view.connections.length ? "No lines yet." : "Add a provider connection first."}</SettingsEmpty>
      : <ul className="divide-y">{view.lines.map(line => <li key={line.id} className="space-y-3 py-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><p className="text-sm font-medium tabular-nums">{displayNumber(line.phoneNumber)}{line.displayName && <span className="font-normal text-muted-foreground"> · {line.displayName}</span>}</p>
            <p className="text-xs text-muted-foreground">{PURPOSES[line.linePurpose]}</p></div>
          <div className="flex flex-wrap gap-1.5"><Badge variant={line.status === "ACTIVE" ? "secondary" : "outline"}>{LINE_STATUS[line.status]}</Badge>
            <Badge variant="outline">{line.registrationConfirmedAt ? "Registration confirmed" : "Registration not confirmed"}</Badge></div>
        </div>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">
          <Detail label="Assigned to">{line.assignedMembership ? line.assignedMembership.userProfile?.displayName || line.assignedMembership.email : "Not assigned"}</Detail>
          <Detail label="Rings">{line.forwardToNumber ? displayNumber(line.forwardToNumber) : "No number set"}</Detail>
          <Detail label="Registration">{line.registrationConfirmedAt ? `${formatLeadDate(line.registrationConfirmedAt, true)}${line.registrationConfirmedBy ? ` by ${line.registrationConfirmedBy.displayName}` : ""}` : "Not confirmed"}</Detail>
        </dl>
        <div className="flex flex-wrap gap-2">
          <FormDialog trigger="Edit" title="Edit line" description="An active line must stay assigned to an active member." submitLabel="Save"
            onSubmit={form => send(`/api/communications/lines/${line.id}`, "PUT", {expectedRevision: line.revision, ...lineBody(form)}, "Line saved.")}><LineFields view={view} line={line} /></FormDialog>
          {!line.registrationConfirmedAt && <Button variant="outline" size="sm" onClick={() => void send(`/api/communications/lines/${line.id}/registration`, "POST", {expectedRevision: line.revision}, "Registration confirmed.")}>Confirm it is registered to the company</Button>}
          <Button variant="outline" size="sm" onClick={() => void send(`/api/communications/lines/${line.id}/active`, "POST", {expectedRevision: line.revision, active: line.status !== "ACTIVE"}, line.status === "ACTIVE" ? "Line disabled." : "Line activated.")}>{line.status === "ACTIVE" ? "Disable" : "Activate"}</Button>
        </div>
      </li>)}</ul>}
  </SettingsCard>;
}

function SuppressionsSection({view, send}: {view: SuppressionsView; send: Send}) {
  const prefix = useId();
  return <SettingsCard title="Do-not-call list" description="Numbers EstateOS must not call, or must not call for marketing. AI follow-up calls respect it too. Entries are kept as evidence when withdrawn. EstateOS does not query the TDRA Do Not Call Registry; record listed numbers here."
    action={<FormDialog trigger={<><Plus aria-hidden="true" />Add number</>} title="Add to the do-not-call list" description="Applies to every agent's calls from now on." submitLabel="Add"
      onSubmit={form => send("/api/communications/suppressions", "POST", {number: text(form, "number"), scope: text(form, "scope"), reason: text(form, "reason"), note: text(form, "note") || null}, "Number added to the do-not-call list.")}>
      <LeadField id={`${prefix}-number`} label="Number"><Input id={`${prefix}-number`} name="number" required placeholder="+971 50 123 4567" /></LeadField>
      <LeadField id={`${prefix}-scope`} label="Applies to"><select id={`${prefix}-scope`} name="scope" className={selectClassName}><option value="ALL">All calls</option><option value="MARKETING">Marketing calls only</option></select></LeadField>
      <LeadField id={`${prefix}-reason`} label="Reason"><select id={`${prefix}-reason`} name="reason" className={selectClassName}>{SUPPRESSION_REASONS.map(reason => <option key={reason} value={reason}>{SUPPRESSION_REASON_LABELS[reason]}</option>)}</select></LeadField>
      <LeadField id={`${prefix}-note`} label="Note (optional)"><textarea id={`${prefix}-note`} name="note" maxLength={500} className={textareaClassName} /></LeadField>
    </FormDialog>}>
    {!view.active.length ? <SettingsEmpty>No numbers on the list.</SettingsEmpty>
      : <div className="-mx-5 overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
        <thead><tr className="border-b text-left text-xs text-muted-foreground"><th scope="col" className="py-2.5 pr-3 pl-5 font-medium">Number</th><th scope="col" className="py-2.5 pr-3 font-medium">Applies to</th>
          <th scope="col" className="py-2.5 pr-3 font-medium">Reason</th><th scope="col" className="py-2.5 pr-3 font-medium">Added</th><th scope="col" className="py-2.5 pr-5"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{view.active.map(item => <tr key={item.id} className="border-b last:border-0">
          <td className="py-2.5 pr-3 pl-5 font-medium tabular-nums whitespace-nowrap">{displayNumber(item.normalizedNumber)}</td>
          <td className="py-2.5 pr-3"><Badge variant={item.scope === "ALL" ? "destructive" : "secondary"}>{item.scope === "ALL" ? "No calls" : "No marketing calls"}</Badge></td>
          <td className="py-2.5 pr-3 text-muted-foreground">{SUPPRESSION_REASON_LABELS[item.reason as keyof typeof SUPPRESSION_REASON_LABELS] ?? item.reason}
            <span className="block text-xs">{SOURCE_LABELS[item.source] ?? "Added by an administrator"}</span></td>
          <td className="py-2.5 pr-3 text-muted-foreground whitespace-nowrap">{formatLeadDate(item.createdAt, true)}{item.createdBy && <span className="block text-xs">{item.createdBy.displayName}</span>}</td>
          <td className="py-2.5 pr-5 text-right">
            <FormDialog trigger="Withdraw" title="Withdraw from the list" description="The number can be called again. The entry is kept with your reason." submitLabel="Withdraw"
              onSubmit={form => send(`/api/communications/suppressions/${item.id}/withdraw`, "POST", {reason: text(form, "reason")}, "Withdrawn from the do-not-call list.")}>
              <LeadField id={`${prefix}-withdraw-${item.id}`} label="Reason"><textarea id={`${prefix}-withdraw-${item.id}`} name="reason" required minLength={3} maxLength={500} className={textareaClassName} placeholder="For example: the customer asked to be called again on 3 Nov." /></LeadField>
            </FormDialog></td>
        </tr>)}</tbody></table></div>}
    {view.withdrawn.length > 0 && <details className="border-t py-3 text-sm"><summary className="cursor-pointer text-xs text-muted-foreground">Withdrawn ({view.withdrawn.length})</summary>
      <ul className="mt-2 space-y-1.5">{view.withdrawn.map(item => <li key={item.id} className="text-xs text-muted-foreground">{displayNumber(item.normalizedNumber)} · withdrawn {item.withdrawnAt ? formatLeadDate(item.withdrawnAt, true) : ""}{item.withdrawnBy ? ` by ${item.withdrawnBy.displayName}` : ""}: {item.withdrawalReason}</li>)}</ul></details>}
    {view.active.length > 0 && <div className="h-1" />}
  </SettingsCard>;
}

const SECTIONS = ["ai-calls", "rules", "providers", "dnc"] as const;
type SectionKey = (typeof SECTIONS)[number];
const isSection = (value: string | null): value is SectionKey => (SECTIONS as readonly string[]).includes(value ?? "");

function SettingsLoading() {
  return <div role="status" aria-label="Loading settings" className="space-y-3">
    {[0, 1, 2].map(index => <div key={index} className="animate-pulse rounded-xl border bg-card p-5"><div className="h-4 w-40 rounded bg-muted" /><div className="mt-3 h-3 w-full max-w-md rounded bg-muted" /><div className="mt-5 h-9 rounded bg-muted/70" /></div>)}
  </div>;
}

/**
 * Communication settings. Owners and administrators get a section menu: AI follow-up calls, calling rules,
 * providers and lines, and the do-not-call list. Managers and agents see the calling rules, read-only.
 */
export function CommunicationSettingsView({organizationId}: {organizationId: string}) {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("section");
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [providers, setProviders] = useState<ProvidersView | null>(null);
  const [suppressions, setSuppressions] = useState<SuppressionsView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => communicationsGet<SettingsView>("/api/communications/settings", "Settings could not be loaded.")
    .then(async rules => ({rules, admin: rules.canManage ? await Promise.all([
      communicationsGet<ProvidersView>("/api/communications/providers", "Providers could not be loaded."),
      communicationsGet<SuppressionsView>("/api/communications/suppressions", "The do-not-call list could not be loaded."),
    ]) : null}))
    .then(({rules, admin}) => {
      setSettings(rules);
      if (admin) { setProviders(admin[0]); setSuppressions(admin[1]); }
      setError(null);
    }, problem => setError(errorMessage(problem, "Settings could not be loaded."))), []);
  useEffect(() => { void load(); }, [load]);

  /** Sends a change; refreshes everything after it, successful or not, so the page shows the stored state. */
  const send: Send = async (path, method, body, success) => {
    try { await communicationsSend(path, organizationId, method, body); toast.success(success); return true; }
    catch (problem) { toast.error(errorMessage(problem, "The change could not be saved.")); throw problem; }
    finally { void load(); }
  };
  const quietSend: Send = (...args) => send(...args).catch(() => false);

  if (error) return <div role="alert" className="space-y-3 rounded-xl border bg-card p-6"><p className="text-sm text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div>;
  if (!settings || (settings.canManage && (!providers || !suppressions))) return <SettingsLoading />;

  if (!settings.canManage) return <div className="space-y-4">
    <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">These are the calling rules your company applies. Only owners and administrators can change them.</p>
    <RulesSection key={`rules-${settings.revision}`} settings={settings} send={send} />
  </div>;

  const section: SectionKey = isSection(requested) ? requested : "ai-calls";
  const select = (key: SectionKey) => router.replace(`?section=${key}`, {scroll: false});
  const verifiedConnections = providers!.connections.filter(connection => connection.connectionStatus === "VERIFIED").length;
  const items: SettingsNavItem<SectionKey>[] = [
    {key: "ai-calls", label: "AI follow-up calls", description: "Call new leads nobody answered", icon: Bot},
    {key: "rules", label: "Calling rules", description: "Hours, limits, marketing, recordings", icon: Scale},
    {key: "providers", label: "Providers and lines", description: `${providers!.connections.length} connection${providers!.connections.length === 1 ? "" : "s"}, ${providers!.lines.length} line${providers!.lines.length === 1 ? "" : "s"}`, icon: PhoneCall,
      meta: verifiedConnections > 0 ? <ShieldCheck className="size-3.5 text-emerald-600" aria-label="A connection is verified" /> : null},
    {key: "dnc", label: "Do-not-call list", description: "Numbers never to call", icon: PhoneOff,
      meta: suppressions!.active.length > 0 ? <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{suppressions!.active.length}</span> : null},
  ];

  return <div className="grid gap-5 lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-8">
    <SettingsNav items={items} current={section} onSelect={select} />
    <div className="min-w-0 space-y-5">
      {section === "ai-calls" && <AiCallSettingsSection organizationId={organizationId} onOpenSection={select} />}
      {section === "rules" && <RulesSection key={`rules-${settings.revision}`} settings={settings} send={send} />}
      {section === "providers" && <>
        <ProvidersSection view={providers!} send={send} />
        <LinesSection view={providers!} send={send} />
        <LiveCallingSection view={providers!} send={quietSend} />
      </>}
      {section === "dnc" && <SuppressionsSection view={suppressions!} send={send} />}
    </div>
  </div>;
}
