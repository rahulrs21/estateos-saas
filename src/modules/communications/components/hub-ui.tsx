"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useReducedMotion } from "motion/react";
import { PhoneIncoming, PhoneMissed, PhoneOutgoing, type LucideIcon } from "lucide-react";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/modules/dashboard/components/motion";
import { IconTile, toneClass, type Tone } from "@/modules/dashboard/components/kpi-card";
import { LeadAvatar } from "@/modules/leads/components/lead-ui";
import { formatDuration } from "../client";
import type { DailyCalls } from "../metrics";
import { CALL_DIRECTION_LABELS, CALL_OUTCOME_LABELS, CALL_STATUS_LABELS, type CallDirection, type CallOutcome, type CallStatus } from "../model";
import { twelveHour } from "@/modules/leads/format-date";

/*
 * Shared pieces of the communication hub. Colour always comes with text: the
 * direction icon and its label, never colour alone.
 *   outgoing answered  teal   ·  outgoing not answered  amber
 *   incoming answered  blue   ·  missed incoming        rose
 */

type CallLike = {direction: CallDirection; answered: boolean; callStatus: CallStatus};

export function callTone(call: CallLike): Tone {
  if (call.direction === "INBOUND") return call.answered ? "blue" : "rose";
  return call.answered ? "teal" : "amber";
}

/** The round direction badge at the start of a call row. */
export function CallDirectionIcon({call, className}: {call: CallLike; className?: string}) {
  const icon = call.direction === "OUTBOUND" ? <PhoneOutgoing className="size-4" /> : call.answered ? <PhoneIncoming className="size-4" /> : <PhoneMissed className="size-4" />;
  return <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", toneClass[callTone(call)], className)} aria-hidden="true">{icon}</span>;
}

const timeFormat = twelveHour({timeZone: "Asia/Dubai", minute: "2-digit"});
const dayFormat = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Dubai", day: "numeric", month: "short"});
const dayKey = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit"});

/** "14:05" for today, "3 Dec" otherwise (Dubai time); the full date is in the title. */
export function ShortTime({value, now}: {value: string; now: number}) {
  const date = new Date(value);
  const today = now > 0 && dayKey.format(date) === dayKey.format(new Date(now));
  return <time dateTime={value} title={`${dayFormat.format(date)}, ${timeFormat.format(date)} (Dubai)`} className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
    {today ? timeFormat.format(date) : now > 0 ? dayFormat.format(date) : ""}
  </time>;
}

type HubCall = CallLike & {
  id: string; startedAt: string; durationSeconds: number; outcome: CallOutcome | null; agent: string; number: string | null;
  lead: {fullName: string} | null; contact: {fullName: string} | null;
};

/** One call in an overview list: who, what happened, the agent and when. The whole row opens the call. */
export function HubCallRow({call, now}: {call: HubCall; now: number}) {
  const who = call.lead?.fullName ?? call.contact?.fullName ?? call.number ?? "Unknown caller";
  return <li>
    <Link href={`/communications/calls/${call.id}`} className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
      <CallDirectionIcon call={call} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium group-hover:underline">{who}</p>
        <p className="truncate text-xs text-muted-foreground">{CALL_DIRECTION_LABELS[call.direction]} · {CALL_STATUS_LABELS[call.callStatus]}{call.answered && call.durationSeconds > 0 ? ` · ${formatDuration(call.durationSeconds)}` : ""} · {call.agent}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <ShortTime value={call.startedAt} now={now} />
        {call.outcome && <span className="max-w-32 truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{CALL_OUTCOME_LABELS[call.outcome]}</span>}
      </div>
    </Link>
  </li>;
}

/** A headline figure with an icon tile; `value` may be text (a duration) or a count that counts up once. */
export function HubStat({label, value, icon, tone, detail, meter}: {label: string; value: number | string; icon: LucideIcon; tone: Tone; detail: ReactNode; meter?: ReactNode}) {
  return <Card className="h-full py-3 shadow-xs sm:py-4"><CardContent className="flex h-full flex-col gap-2.5 px-3 sm:gap-3 sm:px-4">
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0">
        <h3 className="text-xs leading-4 font-medium text-muted-foreground sm:text-[13px] sm:leading-5">{label}</h3>
        <p className="text-xl leading-tight font-semibold tracking-tight tabular-nums sm:text-2xl">{typeof value === "number" ? <AnimatedNumber value={value} /> : value}</p>
      </div>
    </div>
    <div className="mt-auto space-y-2"><div className="text-xs leading-5 text-muted-foreground">{detail}</div>{meter}</div>
  </CardContent></Card>;
}

/** Buttons that pick one view, styled like the lead list/board switch. */
export function Segmented<T extends string>({value, options, onChange, label, className}: {value: T; options: ReadonlyArray<{value: T; label: ReactNode}>; onChange: (value: T) => void; label: string; className?: string}) {
  return <div role="group" aria-label={label} className={cn("inline-flex max-w-full overflow-x-auto rounded-md border bg-muted/40 p-0.5 no-scrollbar", className)}>
    {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
      className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium whitespace-nowrap transition-colors", value === option.value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}>
      {option.label}
    </button>)}
  </div>;
}

const activityConfig = {
  outgoingAnswered: {label: "Outgoing, answered", color: "var(--series-1)"},
  outgoingUnanswered: {label: "Outgoing, not answered", color: "var(--series-4)"},
  incomingAnswered: {label: "Incoming, answered", color: "var(--series-3)"},
  missed: {label: "Missed incoming", color: "var(--series-2)"},
} satisfies ChartConfig;
const SERIES = Object.keys(activityConfig) as Array<keyof typeof activityConfig>;

const axisDay = new Intl.DateTimeFormat("en-AE", {day: "numeric", month: "short", timeZone: "UTC"});
const longDay = new Intl.DateTimeFormat("en-AE", {weekday: "short", day: "numeric", month: "short", timeZone: "UTC"});
const asDate = (date: string) => new Date(`${date}T00:00:00Z`);

/** Finished calls per day, stacked by what happened. The legend names every series in text. */
export function CallActivityChart({daily}: {daily: DailyCalls[]}) {
  const reduce = useReducedMotion();
  const totals = Object.fromEntries(SERIES.map(key => [key, daily.reduce((sum, row) => sum + row[key], 0)])) as Record<(typeof SERIES)[number], number>;
  const summary = `Calls per day over the last ${daily.length} days: ${SERIES.map(key => `${activityConfig[key].label} ${totals[key]}`).join(", ")}.`;
  return <div className="space-y-3">
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs" aria-label="Legend">
      {SERIES.map(key => <li key={key} className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-[3px]" style={{background: activityConfig[key].color}} aria-hidden="true" />
        <span className="text-muted-foreground">{activityConfig[key].label}</span><span className="font-medium tabular-nums">{totals[key]}</span>
      </li>)}
    </ul>
    <ChartContainer config={activityConfig} className="aspect-auto h-56 w-full" role="img" aria-label={summary}>
      <BarChart data={daily} margin={{top: 8, right: 4, bottom: 0, left: -16}} barCategoryGap="22%" accessibilityLayer>
        <CartesianGrid vertical={false} strokeDasharray="3 4" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={value => axisDay.format(asDate(String(value)))} />
        <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={40} tickMargin={4} />
        <ChartTooltip cursor={{fill: "var(--muted)", opacity: 0.6}} content={<ChartTooltipContent indicator="dot" labelFormatter={value => longDay.format(asDate(String(value)))} />} />
        {SERIES.map((key, index) => <Bar key={key} dataKey={key} stackId="calls" fill={`var(--color-${key})`} maxBarSize={22}
          radius={index === SERIES.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={!reduce} animationDuration={600} />)}
      </BarChart>
    </ChartContainer>
  </div>;
}

/** Initials and a name, for agent columns. */
export function AgentName({name}: {name: string}) {
  return <span className="flex min-w-0 items-center gap-2"><LeadAvatar name={name} className="size-7 text-[10px]" /><span className="truncate font-medium">{name}</span></span>;
}
