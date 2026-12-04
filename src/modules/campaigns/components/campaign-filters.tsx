"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { CAMPAIGN_PLATFORMS, CAMPAIGN_STATUSES, CAMPAIGN_STATUS_LABELS } from "../model";
import { PLATFORM_SHORT_LABELS } from "./platform-marker";

/*
 * The Marketing page's period and filters: quick ranges, the dates, and (on the list) status and platform. Every
 * choice applies at once, so a filter is never left picked but not applied. A plain GET form: the address is the
 * filter, shareable and working without JavaScript (Enter or the hidden button submits).
 */

const field = "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";
const dubaiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const daysBefore = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** The quick ranges, ending today in Dubai. */
function presets(today: string) {
  return [
    { label: "7 days", from: daysBefore(today, 6), to: today },
    { label: "30 days", from: daysBefore(today, 29), to: today },
    { label: "90 days", from: daysBefore(today, 89), to: today },
    { label: "This month", from: `${today.slice(0, 7)}-01`, to: today },
  ];
}

export function CampaignFilters({ period, filters }: { period: { from: string; to: string; status?: string; platform?: string }; /** Status and platform (the list only). */ filters?: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const submit = () => form.current?.requestSubmit();
  const today = dubaiToday();
  function choose(from: string, to: string) {
    const element = form.current;
    if (!element) return;
    (element.elements.namedItem("from") as HTMLInputElement).value = from;
    (element.elements.namedItem("to") as HTMLInputElement).value = to;
    submit();
  }
  return <form ref={form} method="get" aria-label="Campaign filters" className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end" data-testid="campaign-filters">
    <div role="group" aria-label="Quick ranges" className="flex w-full gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-0.5 lg:w-auto">
      {presets(today).map(item => {
        const active = item.from === period.from && item.to === period.to;
        return <button key={item.label} type="button" onClick={() => choose(item.from, item.to)} aria-pressed={active}
          className={cn("h-8 shrink-0 flex-1 rounded-md px-3 text-xs font-medium transition-colors lg:flex-none", active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}>{item.label}</button>;
      })}
    </div>
    <div className="grid grid-cols-2 gap-2 lg:flex lg:items-end">
      <label className="min-w-0 space-y-1 text-xs font-medium text-muted-foreground">From<input className={cn(field, "lg:w-40")} type="date" name="from" defaultValue={period.from} max={today} onChange={submit} /></label>
      <label className="min-w-0 space-y-1 text-xs font-medium text-muted-foreground">To<input className={cn(field, "lg:w-40")} type="date" name="to" defaultValue={period.to} max={today} onChange={submit} /></label>
    </div>
    {filters && <div className="grid grid-cols-2 gap-2 lg:ml-auto lg:flex lg:items-end">
      <label className="min-w-0 space-y-1 text-xs font-medium text-muted-foreground">Status
        <select className={cn(field, "lg:w-36")} name="status" defaultValue={period.status ?? ""} onChange={submit}><option value="">Any status</option>{CAMPAIGN_STATUSES.map(status => <option key={status} value={status}>{CAMPAIGN_STATUS_LABELS[status]}</option>)}</select></label>
      <label className="min-w-0 space-y-1 text-xs font-medium text-muted-foreground">Platform
        <select className={cn(field, "lg:w-40")} name="platform" defaultValue={period.platform ?? ""} onChange={submit}><option value="">All platforms</option>{CAMPAIGN_PLATFORMS.map(platform => <option key={platform} value={platform}>{PLATFORM_SHORT_LABELS[platform]}</option>)}</select></label>
    </div>}
    <button type="submit" className="sr-only">Apply</button>
  </form>;
}
