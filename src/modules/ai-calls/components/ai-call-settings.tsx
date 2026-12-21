"use client";

import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, PhoneOutgoing, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { communicationsGet, communicationsSend, errorMessage } from "@/modules/communications/client";
import { SettingsCard, SettingsRow, SwitchField } from "@/modules/communications/components/settings-ui";
import { displayNumber } from "@/modules/communications/phone";
import { formatLeadDate, LeadField, LeadFormMessage, selectClassName, textareaClassName } from "@/modules/leads/components/lead-ui";
import { AI_CALL_LIMITS, AI_CALL_OUTCOME_LABELS, AI_CALL_SKIP_MESSAGES, AI_CALL_STATUS_LABELS, type AiCallJobStatus, type AiCallOutcome, type AiCallSkipReason } from "../model";
import { buildOpeningLine, OPENING_PLACEHOLDERS } from "../opening";
import { SipLineCard } from "./sip-line-card";
import { REQUIREMENT_FIELD_LABELS } from "../requirements";
import { RETELL_AGENT_PROMPT, RETELL_AGENT_SETTINGS, RETELL_POST_CALL_FIELDS } from "../retell-prompt";
import type { getAiCallSettingsView } from "../server/settings";

type View = Awaited<ReturnType<typeof getAiCallSettingsView>>;
type TestCall = View["tests"][number];
type OpenSection = (section: "providers" | "rules") => void;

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
  async function copy() {
    try { await navigator.clipboard.writeText(RETELL_AGENT_PROMPT); toast.success("Prompt copied. Paste it into the Retell agent."); }
    catch { toast.error("Copy failed. Select the text and copy it manually."); }
  }
  return <SettingsRow title="Retell agent setup" description="The AI asks only the essentials (buy, rent or invest; area; bedrooms; budget) or a callback time, in under three minutes. Paste these into your Retell agent.">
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
  </SettingsRow>;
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
  return <SettingsRow title="Check a Retell test call" description="After a test in the Retell dashboard, paste the call ID from Retell's Call History to see exactly what EstateOS would record. Nothing is saved and no call is placed.">
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2"><fieldset disabled={pending || !ready} className="contents">
      <LeadField id={`${prefix}-call`} label="Retell call ID"><Input id={`${prefix}-call`} required value={callId} onChange={event => setCallId(event.target.value.trim())} placeholder="call_…" className="w-72 max-w-full font-mono text-xs" /></LeadField>
      <Button type="submit" variant="outline">{pending ? "Checking…" : "Check call"}</Button>
    </fieldset></form>
    {!ready && <p className="text-xs text-muted-foreground">Choose the Retell connection above and save first.</p>}
    <LeadFormMessage message={error} />
    {checked && <div className="space-y-2 rounded-lg border p-3 text-sm">
      <p className="text-xs text-muted-foreground"><span className="font-mono">{checked.callId}</span> · {checked.callType === "web_call" ? "web call (Retell dashboard)" : checked.callType.replace("_", " ")}</p>
      {!checked.analysed && <p className="text-muted-foreground">Retell has no post-call analysis for this call yet. Wait a minute after the call ends, or check that the analysis fields are set on the agent.</p>}
      {checked.result && <ResultDetails result={checked.result} />}
    </div>}
  </SettingsRow>;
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
  return <SettingsRow title="Test call to my phone" description="The AI assistant calls the number you enter with the real Retell agent and script, as if you were a new lead. No lead is created or changed. Up to 5 test calls a day.">
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2"><fieldset disabled={pending || !ready} className="contents">
      <LeadField id={`${prefix}-number`} label="Your phone number"><Input id={`${prefix}-number`} type="tel" required value={number} onChange={event => setNumber(event.target.value)}
        placeholder="+971 54 000 0000" autoComplete="tel" className="w-56 max-w-full" /></LeadField>
      <Button type="submit"><PhoneOutgoing aria-hidden="true" />{pending ? "Calling…" : "Call me"}</Button>
    </fieldset></form>
    <p className="text-xs text-muted-foreground">{ready ? "Use a phone other than the number the calls show (the calling line or its caller ID): a number cannot call itself."
      : "Choose the Retell connection and the calling line above, and save, first."}</p>
    <LeadFormMessage message={error} />
    {view.tests.length > 0 && <ul className="divide-y rounded-lg border">{view.tests.map(test => <TestCallResult key={test.id} test={test} />)}</ul>}
  </SettingsRow>;
}

const ROLE_LABELS: Record<string, string> = {OWNER: "Owner", ADMIN: "Administrator", MANAGER: "Manager", AGENT: "Agent"};

function CheckList({name, items, selected, disabled, allLabel}: {name: string; items: Array<{id: string; label: string}>; selected: string[]; disabled: boolean; allLabel: string}) {
  if (!items.length) return <p className="text-xs text-muted-foreground">None yet.</p>;
  return <div className="space-y-1.5">
    <p className="text-xs text-muted-foreground">{selected.length ? `${selected.length} selected` : allLabel}</p>
    <div className="max-h-44 divide-y overflow-y-auto rounded-lg border">{items.map(item => <label key={item.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-muted/40">
      <input type="checkbox" name={name} value={item.id} defaultChecked={selected.includes(item.id)} disabled={disabled} className="size-4 accent-primary" />
      <span className="truncate">{item.label}</span></label>)}</div>
  </div>;
}

function UnitInput({unit, className, ...props}: React.ComponentProps<typeof Input> & {unit: string}) {
  return <div className="relative"><Input {...props} className={cn("pr-16 tabular-nums", className)} />
    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">{unit}</span></div>;
}

function jobLabel(job: View["jobs"][number]) {
  if (job.outcome) return AI_CALL_OUTCOME_LABELS[job.outcome as AiCallOutcome] ?? job.outcome;
  if (job.status === "SKIPPED" && job.skipReason) return AI_CALL_SKIP_MESSAGES[job.skipReason as AiCallSkipReason] ?? job.skipReason;
  return AI_CALL_STATUS_LABELS[job.status as AiCallJobStatus] ?? job.status;
}

/** The opening line with its placeholders, and how it sounds for a sample client in the afternoon. */
function OpeningLineField({id, defaultValue}: {id: string; defaultValue: string}) {
  const [value, setValue] = useState(defaultValue);
  const preview = buildOpeningLine(value, {greeting: "Good afternoon", firstName: "Sara", agency: "your company", agentName: "Omar"});
  return <LeadField id={id} label="What the assistant says first" hint={`Placeholders filled on each call: ${OPENING_PLACEHOLDERS.join(", ")}. The greeting follows the time of day.`}>
    <textarea id={id} name="disclosureText" required minLength={AI_CALL_LIMITS.disclosureText.min} maxLength={AI_CALL_LIMITS.disclosureText.max} value={value} onChange={event => setValue(event.target.value)} className={textareaClassName} />
    <p className="rounded-md bg-muted/50 px-3 py-2 text-xs leading-5 text-muted-foreground"><span className="font-medium text-foreground">Sounds like:</span> &ldquo;{preview}&rdquo;</p>
  </LeadField>;
}

function SectionLink({onClick, children}: {onClick?: () => void; children: ReactNode}) {
  if (!onClick) return <>{children}</>;
  return <button type="button" onClick={onClick} className="font-medium text-foreground underline underline-offset-4 hover:text-primary">{children}</button>;
}

/** The three steps the feature follows, with the company's own delay. */
function HowItWorks({delay}: {delay: number}) {
  const steps = [
    {title: "A new lead arrives", body: "From an allowed source, assigned to an agent."},
    {title: `No response in ${delay} minutes`, body: "A call, reply, meeting, viewing, status change or \u201cI'm handling this\u201d counts. Time is counted within calling hours."},
    {title: "The AI assistant calls", body: "It says it is an AI, asks buy, rent or invest, area, bedrooms and budget, or a better time to call back."},
    {title: "Answers go on the lead", body: "Empty fields are filled; different answers wait for the agent to accept. The agent gets a follow-up task."},
  ];
  return <ol className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 xl:grid-cols-4">
    {steps.map((step, index) => <li key={step.title} className="space-y-1 bg-card p-3.5">
      <p className="flex items-center gap-2 text-sm font-medium"><span className="flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] tabular-nums text-muted-foreground">{index + 1}</span>{step.title}</p>
      <p className="text-xs leading-5 text-muted-foreground">{step.body}</p>
    </li>)}
  </ol>;
}

function StatusBadge({enabled, ready}: {enabled: boolean; ready: boolean}) {
  if (enabled && ready) return <Badge>Calling new leads</Badge>;
  if (enabled) return <Badge variant="secondary">On, setup incomplete</Badge>;
  return <Badge variant="outline">Off</Badge>;
}

/**
 * AI follow-up call settings (docs/AI_CALLING_AGENT_PLAN.md#interface): shown to owners and administrators on the
 * calling settings page. The server checks the role, the limits and the disclosure again.
 */
export function AiCallSettingsSection({organizationId, onOpenSection}: {organizationId: string; onOpenSection?: OpenSection}) {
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

  const description = "When nobody responds to a new lead in time, an AI assistant phones the lead, notes their requirements on the lead and hands it back to the assigned agent.";
  if (loadError) return <SettingsCard title="AI follow-up calls" description={description}><div className="space-y-3 py-5"><p role="alert" className="text-sm text-destructive">{loadError}</p>
    <Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></div></SettingsCard>;
  if (!view) return <SettingsCard title="AI follow-up calls" description={description}><p role="status" className="animate-pulse py-5 text-sm text-muted-foreground">Loading AI calling settings…</p></SettingsCard>;

  const {settings, live} = view;
  const doneSteps = live.steps.filter(step => step.done).length;
  const openProviders = onOpenSection && (() => onOpenSection("providers"));
  const openRules = onOpenSection && (() => onOpenSection("rules"));

  return <div className="space-y-5">
    <SettingsCard title={<>AI follow-up calls <StatusBadge enabled={settings.enabled} ready={live.ready} /></>} description={description}>
      <div className="space-y-4 py-5">
        <HowItWorks delay={settings.delayMinutes} />
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          <div><dt className="text-xs text-muted-foreground">Calls after</dt><dd className="font-medium tabular-nums">{settings.delayMinutes} min</dd></div>
          <div><dt className="text-xs text-muted-foreground">Attempts</dt><dd className="font-medium tabular-nums">{settings.maxAttempts === 2 ? `2, ${settings.retryDelayMinutes} min apart` : "1"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Limits</dt><dd className="font-medium tabular-nums">{settings.dailyCallCap}/day · {settings.monthlyMinuteCap.toLocaleString("en-US")} min/month</dd></div>
          <div><dt className="text-xs text-muted-foreground">Real calls</dt><dd className={cn("font-medium tabular-nums", live.ready && "text-emerald-700 dark:text-emerald-400")}>{live.ready ? "Ready" : `${doneSteps} of ${live.steps.length} setup steps`}</dd></div>
        </dl>
        {settings.enabled && !live.ready && <p className="rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          AI calling is on, but no real call is placed until the go-live steps below are done. Leads that reach the time limit are marked &ldquo;Not called&rdquo; with the reason.</p>}
      </div>
    </SettingsCard>

    <SipLineCard view={view} organizationId={organizationId} onConnected={next => setView(next)} testCallAnchor={`${prefix}-test-calls`} />

    <form key={settings.revision} onSubmit={submit}><fieldset disabled={pending} className="contents">
      <SettingsCard title="Settings" description="Applies to every new lead from now on. Calling rules and the do-not-call list are checked before each call."
        footer={<><span className="mr-auto text-xs text-muted-foreground">{settings.revision === 0 ? "Defaults shown, not saved yet." : "Changes apply to leads that have not been called yet."}</span>
          <Button type="submit">{pending ? "Saving…" : "Save AI calling settings"}</Button></>}>
        <SettingsRow title="AI calling" description="Turn it off at any time; calls already scheduled are then skipped.">
          <SwitchField id={`${prefix}-enabled`} name="enabled" defaultChecked={settings.enabled}
            label="Call new leads nobody has responded to" description="The assigned agent always stays responsible for the lead and gets a follow-up task after every AI call." />
        </SettingsRow>
        <SettingsRow title="Timing" description={<>Counted from when the lead arrives, within <SectionLink onClick={openRules}>calling hours</SectionLink>. Leads older than 24 hours are never called.</>}>
          <div className="grid gap-4 sm:grid-cols-3">
            <LeadField id={`${prefix}-delay`} label="Call after" hint={`${AI_CALL_LIMITS.delayMinutes.min} to ${AI_CALL_LIMITS.delayMinutes.max} minutes.`}>
              <UnitInput unit="minutes" id={`${prefix}-delay`} name="delayMinutes" type="number" required min={AI_CALL_LIMITS.delayMinutes.min} max={AI_CALL_LIMITS.delayMinutes.max} defaultValue={settings.delayMinutes} /></LeadField>
            <LeadField id={`${prefix}-attempts`} label="Attempts">
              <select id={`${prefix}-attempts`} name="maxAttempts" defaultValue={settings.maxAttempts} className={selectClassName}><option value={1}>1 call</option><option value={2}>2 calls if unanswered</option></select></LeadField>
            <LeadField id={`${prefix}-retry`} label="Retry after" hint="Only after no answer, busy or voicemail.">
              <UnitInput unit="minutes" id={`${prefix}-retry`} name="retryDelayMinutes" type="number" required min={AI_CALL_LIMITS.retryDelayMinutes.min} max={AI_CALL_LIMITS.retryDelayMinutes.max} defaultValue={settings.retryDelayMinutes} /></LeadField>
          </div>
        </SettingsRow>
        <SettingsRow title="Which leads" description="Only choose sources whose forms tell the lead an AI assistant may call.">
          <div className="grid gap-4 xl:grid-cols-2">
            <LeadField id={`${prefix}-sources`} label="Lead sources">
              <CheckList name="leadSourceIds" items={view.sources.map(source => ({id: source.id, label: source.name}))} selected={settings.leadSourceIds} disabled={pending} allLabel="None selected: every source" /></LeadField>
            <LeadField id={`${prefix}-agents`} label="Agents' leads covered">
              <CheckList name="membershipIds" items={view.members.map(member => ({id: member.id, label: `${member.email} (${ROLE_LABELS[member.role] ?? member.role})`}))} selected={settings.membershipIds} disabled={pending} allLabel="None selected: every assigned agent" /></LeadField>
          </div>
        </SettingsRow>
        <SettingsRow title="Limits" description="When a limit is reached, further leads are not called and show the reason.">
          <div className="grid gap-4 sm:grid-cols-2">
            <LeadField id={`${prefix}-daily`} label="Calls per day (company)">
              <UnitInput unit="calls" id={`${prefix}-daily`} name="dailyCallCap" type="number" required min={AI_CALL_LIMITS.dailyCallCap.min} max={AI_CALL_LIMITS.dailyCallCap.max} defaultValue={settings.dailyCallCap} /></LeadField>
            <LeadField id={`${prefix}-minutes`} label="Minutes per month">
              <UnitInput unit="minutes" id={`${prefix}-minutes`} name="monthlyMinuteCap" type="number" required min={AI_CALL_LIMITS.monthlyMinuteCap.min} max={AI_CALL_LIMITS.monthlyMinuteCap.max} defaultValue={settings.monthlyMinuteCap} /></LeadField>
          </div>
        </SettingsRow>
        <SettingsRow title="Opening line" description="Spoken first on every call: a greeting, the client's name, your company and that the caller is an AI or a virtual assistant.">
          <OpeningLineField id={`${prefix}-disclosure`} defaultValue={settings.disclosureText} />
        </SettingsRow>
        <SettingsRow title="Provider and line" description={<>Set up under <SectionLink onClick={openProviders}>Providers and lines</SectionLink>.</>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <LeadField id={`${prefix}-connection`} label="Retell connection">
              <select id={`${prefix}-connection`} name="providerConnectionId" defaultValue={settings.providerConnectionId ?? ""} className={selectClassName}>
                <option value="">Not chosen</option>{view.connections.map(connection => <option key={connection.id} value={connection.id}>{connection.name} ({connection.status.toLowerCase().replace("_", " ")})</option>)}
              </select></LeadField>
            <LeadField id={`${prefix}-line`} label="Calling line" hint="A voice assistant line: a UAE number registered to the company.">
              <select id={`${prefix}-line`} name="phoneLineId" defaultValue={settings.phoneLineId ?? ""} className={selectClassName}>
                <option value="">Not chosen</option>{view.lines.map(line => <option key={line.id} value={line.id}>{displayNumber(line.phoneNumber)}{line.registered ? "" : " (registration not confirmed)"}</option>)}
              </select></LeadField>
          </div>
        </SettingsRow>
      </SettingsCard>
      <div className="mt-3"><LeadFormMessage message={error} /></div>
    </fieldset></form>

    <SettingsCard title={<>Go live <Badge variant={live.ready ? "secondary" : "outline"}>{live.ready ? "Ready" : `${doneSteps} of ${live.steps.length}`}</Badge></>}
      description={live.ready ? "Everything is in place. While AI calling is on, real calls are placed." : "No real call is placed until every step is done. Step-by-step help: docs/RETELL_SETUP.md."}>
      <ol className="divide-y" data-testid="ai-call-setup-steps">{live.steps.map((step, index) => <li key={step.key} className="flex items-start gap-3 py-3">
        {step.done
          ? <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-3" aria-hidden="true" /></span>
          : <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] tabular-nums text-muted-foreground">{index + 1}</span>}
        <span className="min-w-0 text-sm"><span className={step.done ? "text-muted-foreground" : "font-medium"}>{step.label}</span><span className="sr-only">{step.done ? " (done)" : " (to do)"}</span>
          {!step.done && step.hint && <span className="block text-xs text-muted-foreground">{step.hint}</span>}</span>
      </li>)}</ol>
      <div className="space-y-3 border-t py-4">
        <blockquote className="rounded-lg border-l-4 bg-muted/40 p-3 text-xs leading-5 text-muted-foreground">{view.attestation.text}</blockquote>
        <div className="flex flex-wrap items-center gap-2">
          {settings.liveAttestationVersion !== view.attestation.version
            ? <Button size="sm" disabled={pending || settings.revision === 0} onClick={() => void attest(true)}>I confirm this statement</Button>
            : <><span className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />Confirmed{settings.liveAttestedAt ? ` ${formatLeadDate(settings.liveAttestedAt, true)}` : ""}</span>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => void attest(false)}>Withdraw confirmation</Button></>}
          {settings.revision === 0 && <span className="text-xs text-muted-foreground">Save the settings first.</span>}
        </div>
      </div>
    </SettingsCard>

    <div id={`${prefix}-test-calls`} className="scroll-mt-4" />
    <SettingsCard title="Test the assistant" description="Try the real Retell agent before any lead is called. Test calls use your Retell balance.">
      <TestCallSection view={view} organizationId={organizationId} onPlaced={() => void load()} />
      <CheckCallSection organizationId={organizationId} ready={Boolean(view.settings.providerConnectionId)} />
      <RetellAgentSetup />
    </SettingsCard>

    <SettingsCard title="Recent AI calls" description="The latest calls and skipped calls. Open a lead to see the full result and the requirements captured.">
      {view.jobs.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No AI calls yet.</p>
        : <div className="-mx-5 overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2.5 pr-3 pl-5 font-medium">Lead</th><th scope="col" className="py-2.5 pr-3 font-medium">When</th><th scope="col" className="py-2.5 pr-3 font-medium">Result</th><th scope="col" className="py-2.5 pr-5 text-right font-medium">Length</th></tr></thead>
          <tbody>{view.jobs.map(job => <tr key={job.id} className="border-b last:border-0">
            <td className="py-2.5 pr-3 pl-5"><a className="font-medium underline-offset-4 hover:underline" href={`/workspace/leads/${job.leadId}`}>{job.leadName}</a>{job.attempt > 1 && <span className="ml-1 text-xs text-muted-foreground">(attempt {job.attempt})</span>}</td>
            <td className="py-2.5 pr-3 whitespace-nowrap text-muted-foreground">{formatLeadDate(job.completedAt ?? job.dueAt, true)}</td>
            <td className="py-2.5 pr-3">{jobLabel(job)}{job.simulated && <Badge variant="destructive" className="ml-2">Simulated</Badge>}</td>
            <td className="py-2.5 pr-5 text-right tabular-nums text-muted-foreground">{job.durationSeconds ? `${Math.max(1, Math.round(job.durationSeconds / 60))} min` : "—"}</td>
          </tr>)}</tbody></table></div>}
    </SettingsCard>
  </div>;
}
