import { Bot, PhoneCall } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatLeadDate } from "@/modules/leads/components/lead-ui";
import type { LeadAiCallSummary } from "@/modules/leads/types";

const tag = "inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-px text-[11px] leading-4 whitespace-nowrap";

/**
 * The leads list's AI call badges (docs/AI_CALLING_AGENT_PLAN.md#interface): a callback the lead asked
 * for (overdue in red), and requirements the AI captured. Nothing when there was no finished AI call.
 */
export function LeadAiCallBadges({aiCall, now}: {aiCall?: LeadAiCallSummary | null; now: number}) {
  if (!aiCall) return null;
  const callback = aiCall.outcome === "CALLBACK_REQUESTED";
  if (!callback && !aiCall.hasRequirements) return null;
  const overdue = Boolean(callback && aiCall.callbackAt && now > 0 && Date.parse(aiCall.callbackAt) < now);
  return <span className="inline-flex flex-wrap items-center gap-1" data-testid="lead-ai-call-badges">
    {callback && <span className={cn(tag, overdue ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400" : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300")}
      title="The lead asked the AI assistant for a call back">
      <PhoneCall className="size-3" aria-hidden="true" />
      {aiCall.callbackAt ? <>Call back <time dateTime={aiCall.callbackAt}>{formatLeadDate(aiCall.callbackAt, true)}</time></> : "Callback requested"}
    </span>}
    {aiCall.hasRequirements && <span className={cn(tag, "border-border bg-muted/50 text-foreground/80")} title="The AI assistant captured the lead's requirements">
      <Bot className="size-3" aria-hidden="true" />Requirements captured
    </span>}
  </span>;
}
