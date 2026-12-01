"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Bot, Check, PhoneCall, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { communicationsGet, communicationsSend, errorMessage } from "@/modules/communications/client";
import { formatLeadDate, LeadField, selectClassName } from "@/modules/leads/components/lead-ui";
import { AI_CALL_OUTCOME_LABELS, AI_CALL_OUTCOMES, AI_CALL_SKIP_MESSAGES, AI_CALL_STATUS_LABELS, type AiCallSkipReason } from "../model";
import { REQUIREMENT_FIELD_LABELS, type Requirements } from "../requirements";
import type { LeadAiCallView } from "../server/lead";

const RESPONSE_KINDS: Record<string, string> = {
  CALL_LOGGED: "call logged", CALL_STARTED: "call started", REPLY_SENT: "reply sent", MEETING: "meeting scheduled", VIEWING: "viewing scheduled",
  STATUS_CHANGED: "status changed", STAGE_CHANGED: "stage changed", HANDLING: "marked as handling",
};

const ANSWER_LABELS: Record<keyof Requirements, string> = {
  ...REQUIREMENT_FIELD_LABELS, purpose: "Purpose", timeline: "Timeline", financing: "Financing", projectMentioned: "Project or listing mentioned",
};

function describe(key: keyof Requirements, value: unknown) {
  if (typeof value === "number") return `AED ${value.toLocaleString("en-US")}`;
  const text = String(value);
  const words: Record<string, string> = {BUY: "Buy", RENT: "Rent", INVEST: "Invest", LIVE: "To live in", CASH: "Cash", MORTGAGE: "Mortgage"};
  if (words[text]) return words[text];
  return key === "propertyType" ? text.charAt(0) + text.slice(1).toLowerCase().replaceAll("_", " ") : text;
}

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [target]);
  if (!target) return null;
  const remaining = Math.max(0, Date.parse(target) - now);
  const minutes = Math.floor(remaining / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  return {remaining, label: minutes >= 60 ? formatLeadDate(target, true) : `${minutes}:${String(seconds).padStart(2, "0")}`, longWait: minutes >= 60};
}

/** Development only: give a simulated AI call in progress a result, as the provider would send it. */
function Simulator({leadId, jobId, organizationId, onDone}: {leadId: string; jobId: string; organizationId: string; onDone: (view: LeadAiCallView) => void}) {
  const prefix = useId();
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true);
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const callback = value("callbackAt");
    const answers = Object.fromEntries(["preferred_location", "property_type", "bedrooms", "budget_text", "timeline"].map(key => [key, value(key)]).filter(([, answer]) => answer));
    try {
      onDone(await communicationsSend<LeadAiCallView>(`/api/communications/leads/${leadId}/ai-call/simulate`, organizationId, "POST", {
        jobId, outcome: value("outcome"), callbackAt: callback ? new Date(callback).toISOString() : null, callbackText: null, answers, summary: value("summary") || null,
      }, "The simulated result could not be saved."));
      toast.success("Simulated result recorded.");
    } catch (problem) { toast.error(errorMessage(problem, "The simulated result could not be saved.")); }
    finally { setPending(false); }
  }
  return <form onSubmit={submit} className="space-y-3 rounded-lg border border-dashed border-destructive/40 p-3">
    <p className="text-xs font-medium text-destructive">Developer simulator: no real call is placed.</p>
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      <LeadField id={`${prefix}-outcome`} label="Result"><select id={`${prefix}-outcome`} name="outcome" className={selectClassName} defaultValue="REQUIREMENTS_CAPTURED">
        {AI_CALL_OUTCOMES.map(outcome => <option key={outcome} value={outcome}>{AI_CALL_OUTCOME_LABELS[outcome]}</option>)}</select></LeadField>
      <LeadField id={`${prefix}-callback`} label="Callback time (if asked)"><Input id={`${prefix}-callback`} name="callbackAt" type="datetime-local" /></LeadField>
      <LeadField id={`${prefix}-location`} label="Area"><Input id={`${prefix}-location`} name="preferred_location" placeholder="Dubai Marina" /></LeadField>
      <LeadField id={`${prefix}-type`} label="Property type"><Input id={`${prefix}-type`} name="property_type" placeholder="villa" /></LeadField>
      <LeadField id={`${prefix}-bedrooms`} label="Bedrooms"><Input id={`${prefix}-bedrooms`} name="bedrooms" placeholder="2 or 3" /></LeadField>
      <LeadField id={`${prefix}-budget`} label="Budget (as spoken)"><Input id={`${prefix}-budget`} name="budget_text" placeholder="2 to 3 million" /></LeadField>
      <LeadField id={`${prefix}-timeline`} label="Timeline"><Input id={`${prefix}-timeline`} name="timeline" placeholder="within 3 months" /></LeadField>
      <LeadField id={`${prefix}-summary`} label="Summary"><Input id={`${prefix}-summary`} name="summary" placeholder="Short summary" /></LeadField>
      <Button type="submit" size="sm" variant="outline" className="sm:col-span-2 sm:justify-self-start">{pending ? "Saving…" : "Record simulated result"}</Button>
    </fieldset>
  </form>;
}

/** The AI call card on a lead (docs/AI_CALLING_AGENT_PLAN.md#interface). Hidden when AI calling is off and the lead never had an AI call. */
export function LeadAiCallCard({leadId, organizationId}: {leadId: string; organizationId: string}) {
  const router = useRouter();
  const [view, setView] = useState<LeadAiCallView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(() => communicationsGet<LeadAiCallView>(`/api/communications/leads/${leadId}/ai-call`, "The AI call could not be loaded.")
    .then(data => { setView(data); setError(null); }, problem => setError(errorMessage(problem, "The AI call could not be loaded."))), [leadId]);
  useEffect(() => { void load(); }, [load]);
  const countdown = useCountdown(view?.callAt ?? null);

  const act = async (path: string, body: unknown, success: string) => {
    setPending(true);
    try {
      setView(await communicationsSend<LeadAiCallView>(path, organizationId, "POST", body, "The change could not be saved."));
      toast.success(success);
      router.refresh();
    } catch (problem) { toast.error(errorMessage(problem, "The change could not be saved.")); void load(); }
    finally { setPending(false); }
  };
  const updated = (next: LeadAiCallView) => { setView(next); router.refresh(); };

  if (error) return <Card className="gap-3 py-4 shadow-xs ring-border"><CardContent className="flex flex-wrap items-center gap-3 px-5 text-sm">
    <span role="alert" className="text-destructive">{error}</span><Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw aria-hidden="true" />Try again</Button></CardContent></Card>;
  if (!view) return <div role="status" className="animate-pulse rounded-xl border p-4 text-sm text-muted-foreground">Loading AI call…</div>;
  if (!view.enabled && view.jobs.length === 0) return null;

  const latest = view.jobs[0] ?? null;
  const done = view.jobs.filter(job => job.status === "DONE");
  const result = done[0] ?? null;
  const calling = view.jobs.find(job => job.status === "CALLING") ?? null;
  return <Card className="gap-4 py-5 shadow-xs ring-border" aria-labelledby="ai-call-title">
    <CardHeader className="px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 space-y-1">
      <CardTitle id="ai-call-title" role="heading" aria-level={2} className="flex items-center gap-2"><Bot className="size-4" aria-hidden="true" />AI assistant call</CardTitle>
      <CardDescription>{view.firstResponseAt
        ? `First response ${formatLeadDate(view.firstResponseAt, true)}${view.firstResponseKind ? ` (${RESPONSE_KINDS[view.firstResponseKind] ?? view.firstResponseKind.toLowerCase()})` : ""}.`
        : `If nobody responds within ${view.delayMinutes} minutes, an AI assistant calls the lead during calling hours.`}</CardDescription>
    </div>{latest && <Badge variant={latest.simulated ? "destructive" : "outline"}>{latest.simulated ? "Simulated" : AI_CALL_STATUS_LABELS[latest.status]}</Badge>}</div></CardHeader>
    <CardContent className="space-y-4 px-5">
      {countdown && !view.firstResponseAt && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
        <p className="text-sm" aria-live="polite">{countdown.remaining === 0 ? "The AI assistant will call shortly unless someone responds."
          : countdown.longWait ? <>The AI assistant will call at <strong>{countdown.label}</strong> unless someone responds.</>
          : <>The AI assistant will call in <strong className="tabular-nums">{countdown.label}</strong> unless someone responds.</>}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={pending} onClick={() => void act(`/api/communications/leads/${leadId}/ai-call/handling`, {}, "Marked as handling. The AI will not call.")}><Check aria-hidden="true" />I&apos;m handling this</Button>
          <a href="#calls" className={buttonVariants({variant: "outline", size: "sm"})}><PhoneCall aria-hidden="true" />Call now myself</a>
          {view.canSimulate && <Button size="sm" variant="outline" className="border-dashed border-destructive/50 text-destructive" disabled={pending}
            onClick={() => void act(`/api/communications/leads/${leadId}/ai-call/simulate/start`, {}, "Simulated AI call started. Choose its result below.")}>Start simulated call now</Button>}
        </div>
      </div>}

      {calling && <p className="text-sm">{calling.simulated ? "A simulated AI call is in progress." : "The AI assistant is on the call with this lead now."}</p>}
      {calling?.simulated && view.canSimulate && <Simulator leadId={leadId} jobId={calling.id} organizationId={organizationId} onDone={updated} />}

      {latest?.status === "SKIPPED" && latest.skipReason && <p className="text-sm text-muted-foreground">Not called: {AI_CALL_SKIP_MESSAGES[latest.skipReason as AiCallSkipReason] ?? latest.skipReason}</p>}
      {latest?.status === "CANCELLED" && <p className="text-sm text-muted-foreground">The AI call was cancelled because someone responded.</p>}
      {latest?.status === "SCHEDULED" && latest.attempt > 1 && result && <p className="text-sm text-muted-foreground">The first call was not answered; a second attempt is scheduled for {formatLeadDate(latest.dueAt, true)}.</p>}

      {result && <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{result.outcome ? AI_CALL_OUTCOME_LABELS[result.outcome] : "Finished"}</span>
          <span className="text-muted-foreground">{formatLeadDate(result.completedAt, true)}{result.durationSeconds ? ` · ${Math.max(1, Math.round(result.durationSeconds / 60))} min` : ""}</span>
        </div>
        {result.callbackAt && <p className="rounded-lg border bg-muted/40 p-3 text-sm">Wants a call back <strong>{formatLeadDate(result.callbackAt, true)}</strong>. A follow-up is set for that time.</p>}
        {result.requirements && Object.keys(result.requirements).length > 0 && <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {(Object.entries(result.requirements) as Array<[keyof Requirements, unknown]>).map(([key, value]) => <div key={key} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{ANSWER_LABELS[key]}</dt>
            <dd className="flex flex-wrap items-center gap-1.5">{describe(key, value)}{result.appliedFields.includes(key) && <Badge variant="secondary">Added to lead</Badge>}</dd>
          </div>)}
        </dl>}
        {result.summary && <p className="text-sm leading-6 text-muted-foreground">{result.summary}</p>}
      </div>}

      {view.suggestions.length > 0 && <div className="space-y-2">
        <h3 className="text-sm font-semibold">Different from the lead&apos;s details</h3>
        <p className="text-xs text-muted-foreground">The AI heard something different from what the lead already has. The lead keeps its value unless you accept.</p>
        <ul className="divide-y rounded-lg border">{view.suggestions.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
          <span className="min-w-0"><span className="text-muted-foreground">{REQUIREMENT_FIELD_LABELS[item.field]}:</span> {item.currentValue ? describe(item.field, item.field.startsWith("budget") ? Number(item.currentValue) : item.currentValue) : "empty"} → <strong>{describe(item.field, item.field.startsWith("budget") ? Number(item.suggestedValue) : item.suggestedValue)}</strong></span>
          <span className="flex gap-2">
            <Button size="sm" variant="outline" disabled={pending} onClick={() => void act(`/api/communications/leads/${leadId}/ai-call/suggestions`, {suggestionId: item.id, accept: true}, "Lead updated.")}><Check aria-hidden="true" />Accept</Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => void act(`/api/communications/leads/${leadId}/ai-call/suggestions`, {suggestionId: item.id, accept: false}, "Suggestion discarded.")}><X aria-hidden="true" />Discard</Button>
          </span>
        </li>)}</ul>
      </div>}

      {!countdown && !latest && !view.firstResponseAt && <p className="text-sm text-muted-foreground">No AI call is planned for this lead.</p>}
    </CardContent>
  </Card>;
}
