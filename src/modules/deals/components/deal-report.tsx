import type { ReactNode } from "react";
import Link from "next/link";
import { ChartColumnBig } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DashboardCard, RankedList, SectionEmpty } from "@/modules/dashboard/components/dashboard-card";
import { periodLabel } from "@/modules/dashboard/dashboard-model";
import { ReportTabs } from "@/modules/lead-capture/components/report-tabs";
import { dealCount, daysText, valueLines, type Figure } from "../insights";
import { DEAL_TYPE_LABELS, formatPrice } from "../model";
import type { DealReportData } from "../server/insights";
import { DealsWonChart } from "./deals-won-chart";
import { bucketTitle } from "./period-title";

/* Phase 9 D4.1: the Deals report. The amounts of sales and of rent are shown apart everywhere. */

function Tile({ label, value, notes = [] }: { label: string; value: ReactNode; notes?: string[] }) {
  return <Card className="min-w-0 gap-1 px-4 py-4 shadow-xs sm:px-5 ring-border"><dt className="text-xs text-muted-foreground">{label}</dt>
    <dd><span className="text-lg font-semibold break-words sm:text-xl">{value}</span>{notes.map(note => <span key={note} className="block text-xs leading-5 text-muted-foreground">{note}</span>)}</dd></Card>;
}
const cell = "px-3 py-2.5 text-right whitespace-nowrap tabular-nums";
const amount = (figure: Figure) => figure.count ? formatPrice(figure.value) : "—";
function Table({ caption, heads, children }: { caption: string; heads: string[]; children: ReactNode }) {
  return <div className="-mx-1 overflow-x-auto"><table className="w-full min-w-[34rem] text-sm"><caption className="sr-only">{caption}</caption>
    <thead className="border-b text-xs text-muted-foreground"><tr>{heads.map((head, index) => <th key={head} scope="col" className={index ? "px-3 py-2 text-right font-medium" : "px-3 py-2 text-left font-medium"}>{head}</th>)}</tr></thead>
    <tbody className="divide-y">{children}</tbody></table></div>;
}
const RowHead = ({ children }: { children: ReactNode }) => <th scope="row" className="px-3 py-2.5 text-left font-medium">{children}</th>;

export function DealReport({ data }: { data: DealReportData }) {
  const { period, won, lost, commission, agents } = data, wins = dealCount(won), nothingWon = <SectionEmpty>No deals were won in this period.</SectionEmpty>;
  return <div className="space-y-5" data-testid="deal-report">
    <PageHeader eyebrow="Company analytics" title="Deals report" description={data.administers ? "All company deals won or lost in the chosen days." : "Deals you are responsible for, won or lost in the chosen days."} />
    <ReportTabs current="deals" from={period.from} to={period.to} />
    <Card className="gap-2 px-4 py-4 shadow-xs ring-border">
      <form method="get" aria-label="Report dates" className="grid grid-cols-2 items-end gap-3 sm:flex">
        <label className="grid gap-1.5 text-xs font-medium">From<Input type="date" name="from" defaultValue={period.from} className="h-9 sm:w-40" /></label>
        <label className="grid gap-1.5 text-xs font-medium">To<Input type="date" name="to" defaultValue={period.to} className="h-9 sm:w-40" /></label>
        <Button type="submit" variant="outline" className="col-span-2 h-9">Show</Button>
      </form>
      {period.problem && <p role="alert" className="text-sm text-destructive">{period.problem}</p>}
      <p className="text-xs text-muted-foreground">{periodLabel(period.from, period.to)}, by the day a deal was marked won or fell through (Dubai time).</p>
    </Card>

    <dl className="grid gap-3 sm:grid-cols-3" aria-label="Deals closed">
      <Tile label="Deals won" value={wins.toLocaleString("en-GB")} notes={valueLines(won)} />
      <Tile label="Fell through" value={lost.toLocaleString("en-GB")} />
      <Tile label="Average time to win" value={daysText(data.days)} notes={["From creating the deal to marking it won"]} />
    </dl>
    {commission && <section aria-labelledby="report-commission" className="space-y-2">
      <div className="flex items-baseline justify-between gap-3"><h2 id="report-commission" className="text-sm font-semibold">Commission on the won deals</h2><Link href="/finance" className="text-xs font-medium text-primary hover:underline">Open Finance</Link></div>
      <dl className="grid gap-3 sm:grid-cols-3"><Tile label="Earned" value={formatPrice(commission.earned)} /><Tile label="Received" value={formatPrice(commission.received)} /><Tile label="Still to come" value={formatPrice(commission.earned - commission.received)} /></dl>
      <p className="text-xs leading-5 text-muted-foreground">Without VAT and after any partner broker, before agents are paid.{commission.withoutFee > 0 && <span className="font-medium text-foreground"> {commission.withoutFee} won {commission.withoutFee === 1 ? "deal has" : "deals have"} no fee added, so these amounts are incomplete.</span>}</p>
    </section>}

    <DashboardCard title="Deals won over time" icon={ChartColumnBig} description={`Per ${period.bucket}`}>
      {wins === 0 ? nothingWon : <div className="space-y-3">
        {data.volume.length > 1 && <DealsWonChart data={data.volume} bucket={period.bucket} />}
        <details className="text-sm" open={data.volume.length === 1}><summary className="w-fit cursor-pointer rounded text-xs font-medium text-primary hover:underline">Show amounts as a table</summary><div className="mt-2">
          <Table caption="Deals won over time" heads={["Period", "Sales", "Sales value", "Rentals", "Rent for a year"]}>{data.volume.filter(point => point.sales + point.rentals > 0).map(point => <tr key={point.date}>
            <RowHead>{bucketTitle(point.date, period.bucket)}</RowHead><td className={cell}>{point.sales}</td><td className={cell}>{amount({ count: point.sales, value: point.salesValue })}</td><td className={cell}>{point.rentals}</td><td className={cell}>{amount({ count: point.rentals, value: point.rentalsValue })}</td></tr>)}</Table></div></details>
      </div>}
    </DashboardCard>

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <DashboardCard title="By kind of deal">
        <Table caption="Closed deals by kind" heads={["Kind", "Won", "Value", "Fell through", "Time to win"]}>{data.kinds.map(row => <tr key={row.type}>
          <RowHead>{DEAL_TYPE_LABELS[row.type]}</RowHead><td className={cell}>{row.count}</td><td className={cell}>{amount(row)}{row.type === "RENTAL" && row.count > 0 && <span className="block text-xs text-muted-foreground">a year</span>}</td><td className={cell}>{row.lost}</td><td className={cell}>{daysText(row.days)}</td></tr>)}</Table>
      </DashboardCard>
      <DashboardCard title="Why deals fell through">
        {data.reasons.length ? <RankedList rows={data.reasons} total={lost} unit="deals" /> : <SectionEmpty>No deals fell through in this period.</SectionEmpty>}
      </DashboardCard>
    </div>
    {agents && <DashboardCard title="Won by agent" description="By the agent responsible for the deal">
      {agents.length ? <Table caption="Deals won by agent" heads={["Agent", "Sales", "Sales value", "Rentals", "Rent for a year"]}>{agents.map(row => <tr key={row.id}>
        <RowHead>{row.name}</RowHead><td className={cell}>{row.sales.count}</td><td className={cell}>{amount(row.sales)}</td><td className={cell}>{row.rentals.count}</td><td className={cell}>{amount(row.rentals)}</td></tr>)}</Table> : nothingWon}
    </DashboardCard>}
    <p className="text-xs leading-5 text-muted-foreground">A price and a year&apos;s rent are never added together. A lead marked Won by hand, without a deal, is not in this report. Reopening a deal takes it out again.</p>
  </div>;
}
