import Link from "next/link";
import { Handshake, LayoutGrid, List, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatLeadDate, selectClassName } from "@/modules/leads/components/lead-ui";
import { DEAL_STAGE_LABELS, DEAL_STATUS_LABELS, DEAL_STATUSES, DEAL_TYPE_LABELS, DEAL_TYPES, formatPrice } from "../model";
import { DEAL_DUE_LABELS, DEAL_DUES } from "../insights";
import type { DealCard, DealsPageData } from "../types";
import { ApprovalBadge, DealStatusBadge, STAGE_DOTS } from "./deal-ui";
import { DealsBoard } from "./deals-board";

function href(data: DealsPageData, changes: Record<string, string>) {
  const values: Record<string, string> = { view: data.view === "list" ? "list" : "", type: data.filters.type, status: data.view === "list" ? data.filters.status : "", due: data.filters.due, agent: data.filters.agent, q: data.filters.search, ...changes };
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return `/deals${query.size ? `?${query}` : ""}`;
}

/** The compact table of deals: the list view, and the deals of a property. */
export function DealsTable({ deals }: { deals: DealCard[] }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
    <thead className="border-b bg-muted/30 text-xs text-muted-foreground"><tr>{["Client", "Property", "Stage", "Price", "Agent", "Completion", "Updated"].map(title => <th key={title} scope="col" className="px-4 py-2.5 font-medium">{title}</th>)}</tr></thead>
    <tbody>{deals.map(deal => <tr key={deal.id} className="border-b last:border-0 hover:bg-muted/20">
      <td className="px-4 py-3"><Link href={`/deals/${deal.id}`} className="font-medium underline-offset-4 hover:underline">{deal.client}</Link><span className="block text-xs text-muted-foreground">{deal.reference} · {DEAL_TYPE_LABELS[deal.type]}</span></td>
      <td className="max-w-64 truncate px-4 py-3 text-muted-foreground" title={deal.property}>{deal.property}</td>
      <td className="px-4 py-3">{deal.status === "OPEN" ? <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className={cn("size-2 rounded-full", STAGE_DOTS[deal.stage])} aria-hidden="true" />{DEAL_STAGE_LABELS[deal.stage]}</span> : <DealStatusBadge status={deal.status} />}{deal.winRequested && <span className="mt-1 block"><ApprovalBadge /></span>}</td>
      <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatPrice(deal.price, deal.currency)}</td>
      <td className="px-4 py-3 text-muted-foreground">{deal.agent}</td>
      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{deal.expectedCompletion ? formatLeadDate(deal.expectedCompletion) : "Not set"}</td>
      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatLeadDate(deal.updatedAt)}</td>
    </tr>)}</tbody></table></div>;
}

export function DealsPage({ data }: { data: DealsPageData }) {
  const { filters, view } = data, filtered = Boolean(filters.search || filters.agent || (view === "list" && (filters.type || filters.status || filters.due)));
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const tab = (active: boolean) => cn("rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors", active ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground");
  return <div className="space-y-5">
    <PageHeader title="Deals" description="Offers and sales in progress, from the first offer to the final registration.">
      <nav aria-label="View" className="flex rounded-lg border bg-muted/50 p-0.5"><Link href={href(data, { view: "", status: "", due: "" })} aria-current={view === "board" ? "page" : undefined} className={cn(tab(view === "board"), "inline-flex items-center gap-1.5")}><LayoutGrid className="size-3.5" aria-hidden="true" />Board</Link><Link href={href(data, { view: "list" })} aria-current={view === "list" ? "page" : undefined} className={cn(tab(view === "list"), "inline-flex items-center gap-1.5")}><List className="size-3.5" aria-hidden="true" />List</Link></nav>
    </PageHeader>
    <Card className="gap-0 overflow-hidden py-0 shadow-xs ring-border">
      <div className="flex flex-col gap-3 border-b p-3 lg:flex-row lg:items-center lg:justify-between">
        {view === "board" && <nav aria-label="Kind of deal" className="flex max-w-full overflow-x-auto rounded-lg border bg-muted/50 p-0.5 [scrollbar-width:none]">{DEAL_TYPES.map(type => <Link key={type} href={href(data, { type })} aria-current={data.type === type ? "page" : undefined} className={tab(data.type === type)}>{DEAL_TYPE_LABELS[type]}s</Link>)}</nav>}
        <form action="/deals" className="grid flex-1 grid-cols-2 gap-2 sm:flex sm:items-center lg:justify-end" aria-label="Filter deals">
          {view === "list" ? <><input type="hidden" name="view" value="list" />
            <select name="type" aria-label="Kind of deal" defaultValue={filters.type} className={cn(selectClassName, "h-9 sm:w-44")}><option value="">All kinds</option>{DEAL_TYPES.map(type => <option key={type} value={type}>{DEAL_TYPE_LABELS[type]}</option>)}</select>
            <select name="status" aria-label="Status" defaultValue={filters.status} className={cn(selectClassName, "h-9 sm:w-36")}><option value="">Any status</option>{DEAL_STATUSES.map(status => <option key={status} value={status}>{DEAL_STATUS_LABELS[status]}</option>)}</select>
            <select name="due" aria-label="Completion" defaultValue={filters.due} className={cn(selectClassName, "h-9 sm:w-44")}><option value="">Any completion</option>{DEAL_DUES.map(due => <option key={due} value={due}>{DEAL_DUE_LABELS[due]}</option>)}</select></>
            : <input type="hidden" name="type" value={data.type} />}
          {data.administers && <select name="agent" aria-label="Agent" defaultValue={filters.agent} className={cn(selectClassName, "h-9 sm:w-44")}><option value="">All agents</option>{data.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select>}
          <Input type="search" name="q" aria-label="Search deals" maxLength={100} defaultValue={filters.search} placeholder="Client or property" className="h-9 sm:w-52" />
          <Button type="submit" variant="outline" className="h-9"><Search aria-hidden="true" />Show</Button>
          {filtered && <Link href={view === "list" ? "/deals?view=list" : `/deals?type=${data.type}`} className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>Clear</Link>}
        </form>
      </div>
      {data.deals.length === 0 && (view === "list" || filtered) ? <EmptyState icon={Handshake} title={filtered ? "No deals match" : "No deals yet"} description={filtered ? "Try another name, agent or status." : "Open a lead and select Create deal when the client makes an offer."} className="min-h-72">
        {!filtered && <Link href="/leads" className={buttonVariants({ variant: "outline" })}>Go to leads</Link>}</EmptyState>
        : view === "list" ? <DealsTable deals={data.deals} /> : <>
          {data.deals.length === 0 && <p className="border-b bg-muted/20 px-4 py-3 text-sm text-muted-foreground">No {DEAL_TYPE_LABELS[data.type].toLowerCase()}s yet. <Link href="/leads" className="font-medium text-foreground underline underline-offset-4">Open a lead</Link> and select Create deal when the client makes an offer.</p>}
          <DealsBoard data={data} /></>}
      {view === "list" && data.total > 0 && <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground"><span>{data.total} {data.total === 1 ? "deal" : "deals"} · Page {data.page} of {pages}</span><span className="flex gap-2">
        {data.page > 1 && <Link href={href(data, { page: String(data.page - 1) })} className={buttonVariants({ variant: "outline", size: "sm" })}>Previous</Link>}{data.page < pages && <Link href={href(data, { page: String(data.page + 1) })} className={buttonVariants({ variant: "outline", size: "sm" })}>Next</Link>}</span></div>}
    </Card>
  </div>;
}
