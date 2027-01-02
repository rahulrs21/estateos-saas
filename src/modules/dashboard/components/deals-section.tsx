import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Handshake } from "lucide-react";
import { cn } from "@/lib/utils";
import { dealCount, SOON_DAYS, valueLines, type Split } from "@/modules/deals/insights";
import { periodChange, type DashboardPeriod } from "../dashboard-model";
import type { DashboardData } from "../server/dashboard-data";
import { DashboardCard, SectionEmpty, SectionError } from "./dashboard-card";
import { ChangeBadge } from "./kpi-card";

const integer = new Intl.NumberFormat("en-AE");

/** One figure and what it links to. Sales and rent are written apart, because they are never added together. */
function Figure({ label, value, href, children }: { label: string; value: number; href: string; children?: ReactNode }) {
  return <div className="min-w-0 rounded-lg border bg-muted/20 px-4 py-3">
    <dt className="text-xs font-medium text-muted-foreground"><Link href={href} className="rounded underline-offset-4 hover:text-foreground hover:underline">{label}</Link></dt>
    <dd><span className="text-2xl leading-tight font-semibold tracking-tight">{integer.format(value)}</span><div className="mt-1 space-y-0.5 text-xs leading-5 text-muted-foreground">{children}</div></dd>
  </div>;
}
const Values = ({ split }: { split: Split }) => valueLines(split).map(line => <p key={line} className="break-words tabular-nums">{line}</p>);

/** Phase 9 D4.1: the company's deals for owners and administrators, otherwise the ones the person is responsible for. */
export function DealsSection({ deals, period }: { deals: DashboardData["deals"]; period: DashboardPeriod }) {
  const report = `/workspace/reports/deals?from=${period.from}&to=${period.to}`;
  const list = (query: string) => `/deals?view=list&${query}${deals.status === "ok" && deals.data.own ? `&agent=${deals.data.own}` : ""}`;
  return <DashboardCard title="Deals" icon={Handshake} description={deals.status === "ok" ? deals.data.administers ? "All company deals" : "Deals you are responsible for" : undefined}
    action={<Link href={report} className="inline-flex items-center gap-1 rounded font-medium text-primary hover:underline">View report<ArrowRight className="size-3.5" aria-hidden="true" /></Link>}>
    {deals.status === "error" ? <SectionError message={deals.message} />
      : dealCount(deals.data.open) + dealCount(deals.data.won) + deals.data.wonBefore === 0 ? <SectionEmpty>No deals yet. Open a lead and select Create deal when the client makes an offer.</SectionEmpty>
      : <dl className={cn("grid gap-3 sm:grid-cols-2", deals.data.administers ? "xl:grid-cols-4" : "xl:grid-cols-3")} data-testid="dashboard-deals">
        <Figure label="Open now" value={dealCount(deals.data.open)} href={list("status=OPEN")}><Values split={deals.data.open} /></Figure>
        <Figure label={`Won ${period.within}`} value={dealCount(deals.data.won)} href={report}><p><ChangeBadge change={periodChange(dealCount(deals.data.won), deals.data.wonBefore)} versus={period.versus} /></p><Values split={deals.data.won} /></Figure>
        <Figure label={`Expected to complete in ${SOON_DAYS} days`} value={deals.data.soon} href={list("due=soon")}>
          {deals.data.overdue > 0 ? <p><Link href={list("due=late")} className="font-medium text-(--tile-rose-fg) underline-offset-4 hover:underline">{integer.format(deals.data.overdue)} past the expected date</Link></p> : <p>None past the expected date</p>}</Figure>
        {deals.data.administers && <Figure label="Waiting for approval" value={deals.data.approvals} href={list("due=approval")}><p>{deals.data.approvals ? "An agent asked to mark these won" : "Nothing to approve"}</p></Figure>}
      </dl>}
  </DashboardCard>;
}
