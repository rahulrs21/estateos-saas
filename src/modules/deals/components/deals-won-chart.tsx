"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useReducedMotion } from "motion/react";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { VolumeBucket } from "@/modules/dashboard/dashboard-model";
import type { WonPoint } from "../insights";
import { bucketTitle } from "./period-title";

/* How many deals were won, sales and rentals stacked: a count, so the two may be added. Their money is in the table below it. */
const config = { sales: { label: "Sales", color: "var(--series-1)" }, rentals: { label: "Rentals", color: "var(--series-2)" } } satisfies ChartConfig;
const tick = (date: string, bucket: VolumeBucket) => new Intl.DateTimeFormat("en-AE", { ...(bucket === "month" ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" }), timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

export function DealsWonChart({ data, bucket }: { data: WonPoint[]; bucket: VolumeBucket }) {
  const reduce = useReducedMotion();
  const sales = data.reduce((sum, point) => sum + point.sales, 0), rentals = data.reduce((sum, point) => sum + point.rentals, 0);
  const summary = `Deals won per ${bucket}, ${bucketTitle(data[0].date, bucket)} to ${bucketTitle(data[data.length - 1].date, bucket)}: ${sales} sales and ${rentals} rentals.`;
  return <ChartContainer config={config} className="aspect-auto h-60 w-full" role="img" aria-label={summary}>
    <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} accessibilityLayer>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={value => tick(String(value), bucket)} />
      <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={40} tickMargin={4} />
      <ChartTooltip cursor={{ fillOpacity: 0.5 }} content={<ChartTooltipContent labelFormatter={value => bucketTitle(String(value), bucket)} />} />
      <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
      <Bar dataKey="sales" stackId="won" fill="var(--color-sales)" stroke="var(--card)" strokeWidth={1} maxBarSize={24} radius={[3, 3, 0, 0]} isAnimationActive={!reduce} animationDuration={500} />
      <Bar dataKey="rentals" stackId="won" fill="var(--color-rentals)" stroke="var(--card)" strokeWidth={1} maxBarSize={24} radius={[3, 3, 0, 0]} isAnimationActive={!reduce} animationDuration={500} />
    </BarChart>
  </ChartContainer>;
}
