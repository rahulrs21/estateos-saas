"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { communicationsGet, communicationsSend, errorMessage } from "@/modules/communications/client";
import { displayNumber } from "@/modules/communications/phone";
import { formatLeadDate, LeadField, LeadFormMessage, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { AI_CALL_LIMITS, AI_CALL_OUTCOME_LABELS, AI_CALL_SKIP_MESSAGES, AI_CALL_STATUS_LABELS, type AiCallJobStatus, type AiCallOutcome, type AiCallSkipReason } from "../model";
import type { getAiCallSettingsView } from "../server/settings";

type View = Awaited<ReturnType<typeof getAiCallSettingsView>>;

const ROLE_LABELS: Record<string, string> = {OWNER: "Owner", ADMIN: "Administrator", MANAGER: "Manager", AGENT: "Agent"};

function CheckList({name, items, selected, disabled}: {name: string; items: Array<{id: string; label: string}>; selected: string[]; disabled: boolean}) {
  if (!items.length) return <p className="text-xs text-muted-foreground">None yet.</p>;
  return <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border p-2.5">{items.map(item => <label key={item.id} className="flex items-center gap-2 text-sm">
    <input type="checkbox" name={name} value={item.id} defaultChecked={selected.includes(item.id)} disabled={disabled} className="size-4" />
    <span className="truncate">{item.label}</span></label>)}</div>;
}

function jobLabel(job: View["jobs"][number]) {
  if (job.outcome) return AI_CALL_OUTCOME_LABELS[job.outcome as AiCallOutcome] ?? job.outcome;
  if (job.status === "SKIPPED" && job.skipReason) return AI_CALL_SKIP_MESSAGES[job.skipReason as AiCallSkipReason] ?? job.skipReason;
  return AI_CALL_STATUS_LABELS[job.status as AiCallJobStatus] ?? job.status;
}

/**
 * AI calling agent settings (docs/AI_CALLING_AGENT_PLAN.md#interface): shown to owners and administrators on the
 * calling settings page. The server checks the role, the limits and the disclosure again.
 */
export function AiCallSettingsSection({organizationId}: {organizationId: string}) {
  const prefix = useId();
  const [view, setView] = useState<View | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const load = useCallback(() => communicationsGet<View>("/api/communications/ai-calls/settings", "AI calling settings could not be loaded.")
    .then(data => { setView(data); setLoadError(null); }, problem => setLoadError(errorMessage(problem, "AI calling settings could not be loaded."))), []);
  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!view) return;
    setError(""); setPending(true);
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    try {
      const next = await communicationsSend<View>("/api/communications/ai-calls/settings", organizationId, "PUT", {
        expectedRevision: view.settings.revision, enabled: form.get("enabled") === "on",
        delayMinutes: Number(value("delayMinutes")), maxAttempts: Number(value("maxAttempts")), retryDelayMinutes: Number(value("retryDelayMinutes")),
        dailyCallCap: Number(value("dailyCallCap")), monthlyMinuteCap: Number(value("monthlyMinuteCap")), disclosureText: value("disclosureText"),
        leadSourceIds: form.getAll("leadSourceIds").map(String), membershipIds: form.getAll("membershipIds").map(String),
        providerConnectionId: value("providerConnectionId") || null, phoneLineId: value("phoneLineId") || null,
      }, "The AI calling settings could not be saved.");
      setView(next);
      toast.success("AI calling settings saved.");
    } catch (problem) {
      setError(errorMessage(problem, "The AI calling settings could not be saved."));
      void load();
    } finally { setPending(false); }
  }

  async function attest(confirm: boolean) {
    if (!view) return;
    setPending(true);
    try {
      setView(await communicationsSend<View>("/api/communications/ai-calls/attestation", organizationId, "POST", {confirm, version: view.attestation.version}, "The confirmation could not be saved."));
      toast.success(confirm ? "Confirmation recorded." : "Confirmation withdrawn. Real AI calls are off.");
    } catch (problem) { toast.error(errorMessage(problem, "The confirmation could not be saved.")); }
    finally { setPending(false); }
  }

  const header = <CardHeader className="px-5"><div className="min-w-0 space-y-1">
    <CardTitle role="heading" aria-level={2} className="flex items-center gap-2">AI calling agent {view && <Badge variant={view.settings.enabled ? "default" : "outline"}>{view.settings.enabled ? "On" : "Off"}</Badge>}</CardTitle>
    <CardDescription>When nobody responds to a new lead in time, an AI assistant calls the lead, says it is an AI, and asks for their requirements or a better time to call back. The assigned agent always follows up.</CardDescription>
  </div></CardHeader>;

  if (loadError) return <Card className="gap-4 py-5 shadow-xs ring-border">{header}<CardContent className="space-y-3 px-5"><p role="alert" className="text-sm text-destructive">{loadError}</p>
    <Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></CardContent></Card>;
  if (!view) return <Card className="gap-4 py-5 shadow-xs ring-border">{header}<CardContent className="px-5"><p role="status" className="animate-pulse text-sm text-muted-foreground">Loading AI calling settings…</p></CardContent></Card>;

  const {settings} = view;
  const live = view.live;
  return <Card className="gap-4 py-5 shadow-xs ring-border">{header}<CardContent className="space-y-6 px-5">
    <form key={settings.revision} onSubmit={submit} className="space-y-5"><fieldset disabled={pending} className="space-y-5">
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="size-4" />Call new leads nobody has responded to</label>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <LeadField id={`${prefix}-delay`} label="Call after (minutes)" hint="Counted from when the lead arrives, within calling hours.">
          <Input id={`${prefix}-delay`} name="delayMinutes" type="number" required min={AI_CALL_LIMITS.delayMinutes.min} max={AI_CALL_LIMITS.delayMinutes.max} defaultValue={settings.delayMinutes} /></LeadField>
        <LeadField id={`${prefix}-attempts`} label="Attempts">
          <select id={`${prefix}-attempts`} name="maxAttempts" defaultValue={settings.maxAttempts} className={selectClassName}><option value={1}>1 call</option><option value={2}>2 calls if unanswered</option></select></LeadField>
        <LeadField id={`${prefix}-retry`} label="Retry after (minutes)">
          <Input id={`${prefix}-retry`} name="retryDelayMinutes" type="number" required min={AI_CALL_LIMITS.retryDelayMinutes.min} max={AI_CALL_LIMITS.retryDelayMinutes.max} defaultValue={settings.retryDelayMinutes} /></LeadField>
        <LeadField id={`${prefix}-daily`} label="Calls per day (company)">
          <Input id={`${prefix}-daily`} name="dailyCallCap" type="number" required min={AI_CALL_LIMITS.dailyCallCap.min} max={AI_CALL_LIMITS.dailyCallCap.max} defaultValue={settings.dailyCallCap} /></LeadField>
        <LeadField id={`${prefix}-minutes`} label="Minutes per month">
          <Input id={`${prefix}-minutes`} name="monthlyMinuteCap" type="number" required min={AI_CALL_LIMITS.monthlyMinuteCap.min} max={AI_CALL_LIMITS.monthlyMinuteCap.max} defaultValue={settings.monthlyMinuteCap} /></LeadField>
      </div>
      <LeadField id={`${prefix}-disclosure`} label="Opening line" hint="Spoken first on every call. It must say the caller is an AI or a virtual assistant.">
        <textarea id={`${prefix}-disclosure`} name="disclosureText" required minLength={AI_CALL_LIMITS.disclosureText.min} maxLength={AI_CALL_LIMITS.disclosureText.max} defaultValue={settings.disclosureText} className={textareaClassName} /></LeadField>
      <div className="grid gap-4 lg:grid-cols-2">
        <LeadField id={`${prefix}-sources`} label="Lead sources" hint="None selected means every source. Only choose sources whose forms tell the lead an AI assistant may call.">
          <CheckList name="leadSourceIds" items={view.sources.map(source => ({id: source.id, label: source.name}))} selected={settings.leadSourceIds} disabled={pending} /></LeadField>
        <LeadField id={`${prefix}-agents`} label="Agents' leads covered" hint="None selected means every assigned agent.">
          <CheckList name="membershipIds" items={view.members.map(member => ({id: member.id, label: `${member.email} (${ROLE_LABELS[member.role] ?? member.role})`}))} selected={settings.membershipIds} disabled={pending} /></LeadField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <LeadField id={`${prefix}-connection`} label="Retell connection" hint="Added under Providers above.">
          <select id={`${prefix}-connection`} name="providerConnectionId" defaultValue={settings.providerConnectionId ?? ""} className={selectClassName}>
            <option value="">Not chosen</option>{view.connections.map(connection => <option key={connection.id} value={connection.id}>{connection.name} ({connection.status.toLowerCase().replace("_", " ")})</option>)}
          </select></LeadField>
        <LeadField id={`${prefix}-line`} label="Calling line" hint="A voice assistant line: a UAE number registered to the company.">
          <select id={`${prefix}-line`} name="phoneLineId" defaultValue={settings.phoneLineId ?? ""} className={selectClassName}>
            <option value="">Not chosen</option>{view.lines.map(line => <option key={line.id} value={line.id}>{displayNumber(line.phoneNumber)}{line.registered ? "" : " (registration not confirmed)"}</option>)}
          </select></LeadField>
      </div>
      <Button type="submit">{pending ? "Saving…" : "Save AI calling settings"}</Button>
    </fieldset><LeadFormMessage message={error} /></form>

    <section aria-labelledby={`${prefix}-live`} className="space-y-3 border-t pt-5">
      <h3 id={`${prefix}-live`} className="text-sm font-semibold">Real calls</h3>
      {live.ready
        ? <p className="flex items-center gap-2 text-sm"><ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />Everything is in place. While AI calling is on, real calls are placed.</p>
        : <><p className="text-sm text-muted-foreground">No real call is placed until all of these are done:</p>
          <ul className="space-y-1.5 text-sm">{live.reasons.map(reason => <li key={reason} className="flex items-start gap-2"><ShieldAlert className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{reason}</li>)}</ul></>}
      <blockquote className="rounded-lg border-l-4 bg-muted/40 p-3 text-xs leading-5 text-muted-foreground">{view.attestation.text}</blockquote>
      <div className="flex flex-wrap gap-2">
        {settings.liveAttestationVersion !== view.attestation.version
          ? <Button size="sm" disabled={pending || settings.revision === 0} onClick={() => void attest(true)}>I confirm this statement</Button>
          : <Button size="sm" variant="outline" disabled={pending} onClick={() => void attest(false)}>Withdraw confirmation</Button>}
      </div>
      {settings.revision === 0 && <p className="text-xs text-muted-foreground">Save the settings first.</p>}
    </section>

    <section aria-labelledby={`${prefix}-recent`} className="space-y-3 border-t pt-5">
      <h3 id={`${prefix}-recent`} className="text-sm font-semibold">Recent AI calls</h3>
      {view.jobs.length === 0 ? <p className="text-sm text-muted-foreground">No AI calls yet.</p>
        : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">Lead</th><th scope="col" className="py-2 pr-3 font-medium">When</th><th scope="col" className="py-2 pr-3 font-medium">Result</th><th scope="col" className="py-2 font-medium">Length</th></tr></thead>
          <tbody>{view.jobs.map(job => <tr key={job.id} className="border-b last:border-0">
            <td className="py-2 pr-3"><a className="font-medium underline-offset-4 hover:underline" href={`/workspace/leads/${job.leadId}`}>{job.leadName}</a>{job.attempt > 1 && <span className="ml-1 text-xs text-muted-foreground">(attempt {job.attempt})</span>}</td>
            <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">{formatLeadDate(job.completedAt ?? job.dueAt, true)}</td>
            <td className="py-2 pr-3">{jobLabel(job)}{job.simulated && <Badge variant="destructive" className="ml-2">Simulated</Badge>}</td>
            <td className="py-2 text-muted-foreground">{job.durationSeconds ? `${Math.max(1, Math.round(job.durationSeconds / 60))} min` : "—"}</td>
          </tr>)}</tbody></table></div>}
    </section>
  </CardContent></Card>;
}
