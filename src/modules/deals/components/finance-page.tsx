import Link from "next/link";
import { Download, Search, Settings2, WalletCards } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatLeadDate, selectClassName } from "@/modules/leads/components/lead-ui";
import { FEE_PAYER_LABELS, FEE_STATUS_LABELS, FEE_STATUSES, SHARE_STATUS_LABELS, SHARE_STATUSES } from "../commission";
import { DEAL_TYPE_LABELS, formatPrice } from "../model";
import type { FinanceDeal, FinancePageData } from "../types";
import { FeeStatusBadge, ShareStatusBadge } from "./commission-ui";

function query(data: FinancePageData, page?: number) {
  const values = { ...data.filters, page: page && page > 1 ? String(page) : "" }, search = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return search.size ? `?${search}` : "";
}
const Tile = ({ label, value, detail }: { label: string; value: number; detail: string }) => <Card className="min-w-0 gap-1 px-4 py-4 shadow-xs sm:px-5 ring-border"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tracking-tight break-words tabular-nums sm:text-xl">{formatPrice(value)}</dd><dd className="text-xs text-muted-foreground">{detail}</dd></Card>;
const head = (titles: string[]) => <thead className="border-b bg-muted/30 text-xs text-muted-foreground"><tr>{titles.map(title => <th key={title} scope="col" className="px-4 py-2.5 font-medium whitespace-nowrap">{title}</th>)}</tr></thead>;
const DealCells = ({ row }: { row: FinanceDeal }) => <><td className="px-4 py-3"><Link href={`/deals/${row.dealId}`} className="font-medium underline-offset-4 hover:underline">{row.client}</Link><span className="block text-xs text-muted-foreground">{row.reference} · {DEAL_TYPE_LABELS[row.type]}</span></td><td className="max-w-56 truncate px-4 py-3 text-muted-foreground" title={row.property}>{row.property}</td></>;
const cell = "px-4 py-3 whitespace-nowrap tabular-nums", count = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;

export function FinancePage({ data }: { data: FinancePageData }) {
  const { filters } = data, all = data.view === "ALL", filtered = Object.values(filters).some(Boolean), pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const fee = (status: string) => (data.view === "ALL" ? data.totals.find(row => row.status === status) : undefined) ?? { count: 0, amount: 0, agency: 0, vat: 0, agents: 0 };
  const own = (status: string) => (data.view === "OWN" ? data.totals.find(row => row.status === status) : undefined) ?? { count: 0, amount: 0 };
  return <div className="space-y-5">
    <PageHeader title="Finance" description={all ? "Commission from your deals: what clients owe, what has come in, and what agents are due." : "Your commission from the deals you share in."}>
      {all && <Link href="/settings/commission" className={buttonVariants({ variant: "outline" })}><Settings2 aria-hidden="true" />Commission settings</Link>}
      {data.total > 0 && <a href={`/api/finance/export${query(data)}`} download className={buttonVariants({ variant: "outline" })}><Download aria-hidden="true" />Export CSV</a>}
    </PageHeader>
    <dl className={cn("grid grid-cols-2 gap-3", all ? "xl:grid-cols-4" : "lg:grid-cols-3")}>{all ? <>
      <Tile label="Expected" value={fee("EXPECTED").amount} detail={count(fee("EXPECTED").count, "fee")} /><Tile label="Invoiced" value={fee("INVOICED").amount} detail={count(fee("INVOICED").count, "fee")} />
      <Tile label="Received" value={fee("RECEIVED").amount} detail={`Agency keeps ${formatPrice(fee("RECEIVED").agency)}`} /><Tile label="Due to agents" value={data.view === "ALL" ? data.dueToAgents : 0} detail="From fees already received" /></>
      : <><Tile label="Not due" value={own("NOT_DUE").amount} detail="Waiting for the client to pay" /><Tile label="Due" value={own("DUE").amount} detail={count(own("DUE").count, "share")} /><Tile label="Paid" value={own("PAID").amount} detail={count(own("PAID").count, "share")} /></>}</dl>
    <Card className="gap-0 overflow-hidden py-0 shadow-xs ring-border">
      <form action="/finance" aria-label="Filter commission" className="grid grid-cols-2 items-end gap-2 border-b p-3 sm:flex sm:flex-wrap lg:justify-end">
        <select name="status" aria-label="Status" defaultValue={filters.status} className={cn(selectClassName, "h-9 sm:w-36")}><option value="">Any status</option>{all ? FEE_STATUSES.map(status => <option key={status} value={status}>{FEE_STATUS_LABELS[status]}</option>) : SHARE_STATUSES.map(status => <option key={status} value={status}>{SHARE_STATUS_LABELS[status]}</option>)}</select>
        {data.view === "ALL" && <select name="agent" aria-label="Agent" defaultValue={filters.agent} className={cn(selectClassName, "h-9 sm:w-44")}><option value="">All agents</option>{data.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select>}
        <label className="text-xs text-muted-foreground sm:flex sm:items-center sm:gap-2">{all ? "Received from" : "Paid from"}<Input type="date" name="from" defaultValue={filters.from} className="h-9 text-foreground sm:w-38" /></label>
        <label className="text-xs text-muted-foreground sm:flex sm:items-center sm:gap-2">to<Input type="date" name="to" aria-label={all ? "Received to" : "Paid to"} defaultValue={filters.to} className="h-9 text-foreground sm:w-38" /></label>
        <Button type="submit" variant="outline" className="h-9"><Search aria-hidden="true" />Show</Button>{filtered && <Link href="/finance" className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>Clear</Link>}
      </form>
      {data.total === 0 ? <EmptyState icon={WalletCards} title={filtered ? "Nothing matches" : "No commission yet"} description={filtered ? "Try another status, agent or period." : all ? "Open a deal and select Add fee to record its commission." : "Your shares appear here when an owner or administrator adds them to a deal."} className="min-h-72">{!filtered && <Link href="/deals" className={buttonVariants({ variant: "outline" })}>Go to deals</Link>}</EmptyState>
        : <div className="overflow-x-auto">{data.view === "ALL" ? <table className="w-full min-w-[1080px] text-left text-sm">{head(["Client", "Property", "Paid by", "Fee", "VAT", "Partner", "Agents", "Agency", "Status"])}
          <tbody>{data.fees.map(row => <tr key={row.id} className="border-b last:border-0 hover:bg-muted/20"><DealCells row={row} /><td className="px-4 py-3">{FEE_PAYER_LABELS[row.payer]}</td><td className={cn(cell, "font-medium")}>{formatPrice(row.amount)}</td><td className={cn(cell, "text-muted-foreground")}>{formatPrice(row.vat)}</td><td className={cn(cell, "text-muted-foreground")}>{row.partner ? formatPrice(row.partner) : "None"}</td>
            <td className={cell}>{formatPrice(row.agents)}{row.shares.length > 0 && <span className="block text-xs text-muted-foreground">{row.shares.map(share => `${share.name}: ${SHARE_STATUS_LABELS[share.status].toLowerCase()}`).join(", ")}</span>}</td><td className={cell}>{formatPrice(row.agency)}</td><td className="px-4 py-3"><FeeStatusBadge status={row.status} />{(row.receivedOn ?? row.invoicedOn) && <span className="mt-1 block text-xs whitespace-nowrap text-muted-foreground">{formatLeadDate(row.receivedOn ?? row.invoicedOn ?? "")}</span>}</td></tr>)}</tbody></table>
          : <table className="w-full min-w-[640px] text-left text-sm">{head(["Client", "Property", "Your share", "Status", "Paid on"])}
            <tbody>{data.shares.map(row => <tr key={row.id} className="border-b last:border-0 hover:bg-muted/20"><DealCells row={row} /><td className={cn(cell, "font-medium")}>{formatPrice(row.amount)}</td><td className="px-4 py-3"><ShareStatusBadge status={row.status} /></td><td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{row.paidOn ? formatLeadDate(row.paidOn) : "Not paid"}</td></tr>)}</tbody></table>}</div>}
      {data.total > 0 && <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground"><span>{count(data.total, all ? "fee" : "share")} · Page {data.page} of {pages}</span><span className="flex gap-2">
        {data.page > 1 && <Link href={`/finance${query(data, data.page - 1)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Previous</Link>}{data.page < pages && <Link href={`/finance${query(data, data.page + 1)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Next</Link>}</span></div>}
    </Card>
    <p className="text-xs text-muted-foreground">EstateOS records commission. It does not move money.</p>
  </div>;
}
