"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Check, Copy, PhoneOutgoing, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { communicationsGet, communicationsSend, errorMessage } from "@/modules/communications/client";
import { displayNumber } from "@/modules/communications/phone";
import { formatLeadDate, LeadField, LeadFormMessage, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { AI_CALL_LIMITS, AI_CALL_OUTCOME_LABELS, AI_CALL_SKIP_MESSAGES, AI_CALL_STATUS_LABELS, type AiCallJobStatus, type AiCallOutcome, type AiCallSkipReason } from "../model";
import { REQUIREMENT_FIELD_LABELS } from "../requirements";
import { RETELL_AGENT_PROMPT, RETELL_AGENT_SETTINGS, RETELL_POST_CALL_FIELDS } from "../retell-prompt";
import type { getAiCallSettingsView } from "../server/settings";

type View = Awaited<ReturnType<typeof getAiCallSettingsView>>;
type TestCall = View["tests"][number];

const ANSWER_LABELS: Record<string, string> = {
  ...REQUIREMENT_FIELD_LABELS, purpose: "Purpose", timeline: "Timeline", financing: "Financing", projectMentioned: "Project or listing mentioned",
};

type Result = NonNullable<TestCall["result"]>;

/** What EstateOS reads from a call's analysis: the same parsing a real AI call gets. */
function ResultDetails({result}: {result: Result}) {
  return <div className="space-y-2">
    <p><span className="text-muted-foreground">Result:</span> {AI_CALL_OUTCOME_LABELS[result.outcome]}{result.durationSeconds ? ` · ${Math.max(1, Math.round(result.durationSeconds / 60))} min` : ""}</p>
    {(result.callbackAt || result.callbackText) && <p><span className="text-muted-foreground">Callback:</span> {result.callbackAt ? formatLeadDate(result.callbackAt, true) : ""}{result.callbackText ? ` ("${result.callbackText}")` : ""}</p>}
    {Object.keys(result.requirements).length > 0 && <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">{Object.entries(result.requirements).map(([key, value]) => <div key={key}>
      <dt className="text-xs text-muted-foreground">{ANSWER_LABELS[key] ?? key}</dt><dd>{typeof value === "number" ? `AED ${value.toLocaleString("en-US")}` : String(value)}</dd></div>)}</dl>}
    {result.summary && <p className="text-muted-foreground">{result.summary}</p>}
    <details className="text-xs"><summary className="cursor-pointer text-muted-foreground">Fields as Retell sent them</summary>
      <pre className="mt-1 overflow-x-auto rounded bg-muted p-2">{JSON.stringify(result.raw, null, 2)}</pre></details>
  </div>;
}

type CheckedCall = {callId: string; callType: string; analysed: boolean; result: Result | null};

/** The Retell agent set-up to paste (prompt, settings, post-call fields), kept in one place with the guide. */
function RetellAgentSetup() {
  const prefix = useId();
  async function copy() {
    try { await navigator.clipboard.writeText(RETELL_AGENT_PROMPT); toast.success("Prompt copied. Paste it into the Retell agent."); }
    catch { toast.error("Copy failed. Select the text and copy it manually."); }
  }
  return <section aria-labelledby={`${prefix}-title`} className="space-y-2 border-t pt-5">
    <h3 id={`${prefix}-title`} className="text-sm font-semibold">Retell agent setup</h3>
    <p className="text-sm text-muted-foreground">The AI asks only the essentials (buy, rent or invest; area; bedrooms; budget) or a callback time, in under three minutes. Paste these into your Retell agent.</p>
    <details className="group rounded-lg border">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Prompt, settings and post-call fields</summary>
      <div className="space-y-4 border-t p-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-muted-foreground">Prompt (Retell LLM, single prompt)</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void copy()}><Copy aria-hidden="true" />Copy prompt</Button></div>
          <pre className="max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs leading-5 whitespace-pre-wrap">{RETELL_AGENT_PROMPT}</pre>
        </div>
        <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">{RETELL_AGENT_SETTINGS.map(item => <div key={item.name} className="flex justify-between gap-3 border-b py-1 last:border-0 sm:last:border-b">
          <dt className="text-muted-foreground">{item.name}</dt><dd className="text-right font-medium">{item.value}</dd></div>)}</dl>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">Post-call analysis fields (names must match exactly)</p>
          <ul className="space-y-1 text-xs">{RETELL_POST_CALL_FIELDS.map(field => <li key={field.name} className="flex flex-wrap gap-x-2">
            <code className="font-medium">{field.name}</code><span className="text-muted-foreground">{field.type}</span>{!field.essential && <span className="text-muted-foreground">(optional)</span>}</li>)}</ul>
        </div>
      </div>
    </details>
  </section>;
}

/** "Check a Retell test call": what EstateOS would record from a call made in the Retell dashboard. Free: no call is placed. */
function CheckCallSection({organizationId, ready}: {organizationId: string; ready: boolean}) {
  const prefix = useId();
  const [callId, setCallId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState<CheckedCall | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    try { setChecked(await communicationsSend<CheckedCall>("/api/communications/ai-calls/check-call", organizationId, "POST", {callId}, "The call could not be checked.")); }
    catch (problem) { setChecked(null); setError(errorMessage(problem, "The call could not be checked.")); }
    finally { setPending(false); }
  }
  return <section aria-labelledby={`${prefix}-title`} className="space-y-3 border-t pt-5">
    <div className="space-y-1"><h3 id={`${prefix}-title`} className="text-sm font-semibold">Check a Retell test call</h3>
      <p className="text-sm text-muted-foreground">After a test in the Retell dashboard, copy the call ID from Retell&apos;s Call History and paste it here to see exactly what EstateOS would record from it. Nothing is saved and no call is placed.</p></div>
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2"><fieldset disabled={pending || !ready} className="contents">
      <LeadField id={`${prefix}-call`} label="Retell call ID"><Input id={`${prefix}-call`} required value={callId} onChange={event => setCallId(event.target.value.trim())} placeholder="call_…" className="w-72 font-mono text-xs" /></LeadField>
      <Button type="submit" variant="outline">{pending ? "Checking…" : "Check call"}</Button>
    </fieldset></form>
    <LeadFormMessage message={error} />
    {checked && <div className="space-y-2 rounded-lg border p-3 text-sm">
      <p className="text-xs text-muted-foreground"><span className="font-mono">{checked.callId}</span> · {checked.callType === "web_call" ? "web call (Retell dashboard)" : checked.callType.replace("_", " ")}</p>
      {!checked.analysed && <p className="text-muted-foreground">Retell has no post-call analysis for this call yet. Wait a minute after the call ends, or check that the analysis fields are set on the agent.</p>}
      {checked.result && <ResultDetails result={checked.result} />}
    </div>}
  </section>;
}

/** One test call and what Retell's analysis returned (the same parsing a real AI call gets). */
function TestCallResult({test}: {test: TestCall}) {
  const status = test.status === "FAILED" ? <Badge variant="destructive">Not placed</Badge>
    : test.status === "DONE" ? <Badge variant="outline">Result received</Badge> : <Badge variant="secondary">Waiting for the result…</Badge>;
  const result = test.result;
  return <li className="space-y-2 p-3 text-sm">
    <div className="flex flex-wrap items-center gap-2"><span className="font-medium tabular-nums">{displayNumber(test.toNumber)}</span>
      <span className="text-xs text-muted-foreground">{formatLeadDate(test.createdAt, true)}</span>{status}</div>
    {test.status === "FAILED" && <p className="text-xs text-muted-foreground">Retell refused to start the call. Check the number, the agent and the Retell balance.</p>}
    {result && <ResultDetails result={result} />}
  </li>;
}

/** "Test call to my phone": the real Retell agent calls the number typed here; no lead is involved. */
function TestCallSection({view, organizationId, onPlaced}: {view: View; organizationId: string; onPlaced: () => void}) {
  const prefix = useId();
  const [number, setNumber] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(view.settings.providerConnectionId && view.settings.phoneLineId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    try {
      await communicationsSend("/api/communications/ai-calls/test-call", organizationId, "POST", {number}, "The test call could not be started.");
      toast.success("Calling now. Answer your phone; the result appears here a minute after you hang up.");
      onPlaced();
    } catch (problem) { setError(errorMessage(problem, "The test call could not be started.")); }
    finally { setPending(false); }
  }
  return <section aria-labelledby={`${prefix}-title`} className="space-y-3 border-t pt-5">
    <div className="space-y-1"><h3 id={`${prefix}-title`} className="text-sm font-semibold">Test call to my phone</h3>
      <p className="text-sm text-muted-foreground">The AI assistant calls the number you enter, with the real Retell agent and script, as if you were a new lead. No lead is created or changed. Up to 5 test calls a day.</p>
      <p className="text-xs text-muted-foreground">Use a phone other than the number the calls show (the calling line or its caller ID): a number cannot call itself.</p></div>
    {!ready && <p className="text-xs text-muted-foreground">Choose the Retell connection and the calling line above, and save, first.</p>}
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2"><fieldset disabled={pending || !ready} className="contents">
      <LeadField id={`${prefix}-number`} label="Your phone number"><Input id={`${prefix}-number`} type="tel" required value={number} onChange={event => setNumber(event.target.value)}
        placeholder="+971 54 000 0000" autoComplete="tel" className="w-56" /></LeadField>
      <Button type="submit"><PhoneOutgoing aria-hidden="true" />{pending ? "Calling…" : "Call me"}</Button>
    </fieldset></form>
    <LeadFormMessage message={error} />
    {view.tests.length > 0 && <ul className="divide-y rounded-lg border">{view.tests.map(test => <TestCallResult key={test.id} test={test} />)}</ul>}
  </section>;
}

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
  // While a test call waits for Retell's result, check again every 10 seconds (for up to 15 minutes after it was placed).
  const placedAt = view?.tests.filter(test => test.status === "PLACED").map(test => test.createdAt).sort().at(-1) ?? null;
  useEffect(() => {
    if (!placedAt || Date.now() - Date.parse(placedAt) > 15 * 60_000) return;
    const timer = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(timer);
  }, [placedAt, load]);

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

    <RetellAgentSetup />
    <TestCallSection view={view} organizationId={organizationId} onPlaced={() => void load()} />
    <CheckCallSection organizationId={organizationId} ready={Boolean(view.settings.providerConnectionId)} />

    <section aria-labelledby={`${prefix}-live`} className="space-y-3 border-t pt-5">
      <h3 id={`${prefix}-live`} className="text-sm font-semibold">Real calls</h3>
      {live.ready
        ? <p className="flex items-center gap-2 text-sm"><ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />Everything is in place. While AI calling is on, real calls are placed.</p>
        : <p className="text-sm text-muted-foreground">No real call is placed until every step is done ({live.steps.filter(step => step.done).length} of {live.steps.length}). Step-by-step help: docs/RETELL_SETUP.md.</p>}
      <ol className="space-y-1.5 text-sm" data-testid="ai-call-setup-steps">{live.steps.map((step, index) => <li key={step.key} className="flex items-start gap-2.5">
        {step.done
          ? <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-3" aria-hidden="true" /></span>
          : <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] text-muted-foreground">{index + 1}</span>}
        <span className="min-w-0"><span className={step.done ? "text-muted-foreground" : "font-medium"}>{step.label}</span><span className="sr-only">{step.done ? " (done)" : " (to do)"}</span>
          {!step.done && step.hint && <span className="block text-xs text-muted-foreground">{step.hint}</span>}</span>
      </li>)}</ol>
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
