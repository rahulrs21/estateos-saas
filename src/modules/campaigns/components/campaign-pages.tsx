import Link from "next/link";
import { ArrowLeft, ChevronRight, Link2, Megaphone, Target } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LEAD_CHANNEL_LABELS, type LeadChannel } from "@/modules/lead-capture/attribution";
import { dealCount, returnPerDirham, valueLines, type CampaignDeals } from "@/modules/deals/insights";
import type { CampaignPageData, CampaignsPageData } from "../server/service";
import {
  CAMPAIGN_PLATFORMS, CAMPAIGN_PLATFORM_LABELS, CAMPAIGN_STATUS_LABELS, costs, formatMoney,
  type CampaignFigures, type CampaignPlatform, type CampaignRow, type CampaignStatus,
} from "../model";
import { CampaignDialog, DeleteSpendButton, SpendDialog } from "./campaign-forms";
import { CampaignFilters } from "./campaign-filters";
import { PlatformMarker } from "./platform-marker";

/*
 * Phase 7F.1: the Marketing page and a campaign's page (docs/CAMPAIGNS_PLAN.md). Spend is shown per currency and
 * never converted; cost per lead appears when a campaign's spend is in one currency. Names come from URLs and ad
 * platforms: text only. A table on wide screens, a card per campaign on phones.
 */

const platformLabel = (platform: string | null) => platform && (CAMPAIGN_PLATFORMS as readonly string[]).includes(platform) ? CAMPAIGN_PLATFORM_LABELS[platform as CampaignPlatform] : platform === "direct" || !platform ? "—" : platform;
const spendText = (spend: CampaignFigures["spend"]) => spend.length ? spend.map(item => formatMoney(item.amountMinor, item.currency)).join(" + ") : "—";
const costText = (minor: number | null, currency: string | null) => minor === null || !currency ? "—" : formatMoney(minor, currency);
const campaignHref = (key: string, period: { from: string; to: string }) => `/workspace/marketing/campaigns/${encodeURIComponent(key)}?from=${period.from}&to=${period.to}`;
const count = (value: number) => value.toLocaleString("en-GB");
const shortDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const STATUS_TONES: Record<CampaignStatus, string> = { ACTIVE: "bg-emerald-500", PAUSED: "bg-amber-500", ENDED: "bg-muted-foreground/60" };
/** A campaign's status as a quiet pill; a campaign only found in leads has none yet. */
function StatusPill({ status }: { status: CampaignStatus | null }) {
  if (!status) return <span className="inline-flex items-center rounded-full border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground">Found in leads</span>;
  return <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"><span aria-hidden className={cn("size-1.5 rounded-full", STATUS_TONES[status])} />{CAMPAIGN_STATUS_LABELS[status]}</span>;
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="min-w-0 bg-card px-4 py-3">
    <p className="text-xs font-medium text-muted-foreground">{label}</p>
    <p className="mt-1 truncate text-lg font-semibold tracking-tight tabular-nums sm:text-xl" title={value}>{value}</p>
    {note && <p className="truncate text-[11px] text-muted-foreground">{note}</p>}
  </div>;
}

function Figures({ figures }: { figures: CampaignFigures }) {
  const cost = costs(figures);
  // A hairline grid: the 1px gaps show the border colour between tiles at every width.
  return <section aria-label="Totals" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3 xl:grid-cols-6">
    <Tile label="Spend" value={spendText(figures.spend)} note={figures.spend.length > 1 ? "Several currencies" : undefined} />
    <Tile label="Leads" value={count(figures.leads)} />
    <Tile label="Qualified" value={count(figures.qualified)} />
    <Tile label="Won" value={count(figures.won)} />
    <Tile label="Cost per lead" value={costText(cost.perLead, cost.currency)} />
    <Tile label="Cost per qualified" value={costText(cost.perQualified, cost.currency)} />
  </section>;
}

const returnText = (deals: CampaignDeals | undefined, spend: CampaignFigures["spend"]) => { const minor = deals && dealCount(deals.won) ? returnPerDirham(deals.earned, spend) : null; return minor === null ? "—" : formatMoney(minor, "AED", { decimals: true }); };
const dealsText = (value: number) => `${count(value)} ${value === 1 ? "deal" : "deals"}`;

/** Phase 9 D4.1: what the leads turned into. Owners and administrators only; others never receive the figures. */
function DealFigures({ deals, spend, failed }: { deals: CampaignDeals | null; spend: CampaignFigures["spend"]; failed: boolean }) {
  if (failed) return <p role="alert" className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">Deals and revenue could not be loaded. Reload the page to try again.</p>;
  if (!deals) return null;
  const won = dealCount(deals.won), open = dealCount(deals.open);
  return <section aria-labelledby="campaign-deals" className="space-y-2" data-testid="campaign-deals">
    <h2 id="campaign-deals" className="text-sm font-semibold">Deals from these leads</h2>
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border xl:grid-cols-4">
      <Tile label="Deals won" value={count(won)} note={valueLines(deals.won).join(" + ") || undefined} />
      <Tile label="Revenue" value={formatMoney(deals.earned, "AED")} note={`${formatMoney(deals.received, "AED")} received`} />
      <Tile label="Return per AED 1 spent" value={returnText(deals, spend)} note={spend.length && (spend.length > 1 || spend[0].currency !== "AED") ? "Needs all spend in AED" : !spend.length ? "No spend entered" : undefined} />
      <Tile label="Still open" value={count(open)} note={valueLines(deals.open).join(" + ") || undefined} />
    </div>
    <p className="text-[11px] leading-5 text-muted-foreground">Revenue is your commission on the won deals, without VAT and after any partner broker, before agents are paid. The dates choose the leads, not the deals: a sale can take months, so recent days look low at first.
      {deals.withoutFee > 0 && <span className="font-medium text-foreground"> {dealsText(deals.withoutFee)} won without a fee added, so revenue is incomplete.</span>}</p>
  </section>;
}

export function CampaignsAccess({ message }: { message: string }) {
  return <div className="space-y-6"><PageHeader eyebrow="Marketing" title="Campaigns" description="What each campaign cost and what it brought in." />
    <Card className="py-6 ring-border"><EmptyState icon={Megaphone} title="Campaigns are not available" description={message} className="min-h-72">
      <Link href="/workspace/dashboard" className={buttonVariants({ variant: "outline" })}>Back to dashboard</Link></EmptyState></Card></div>;
}

export function CampaignsList({ data }: { data: CampaignsPageData }) {
  const { period, rows, totals } = data;
  return <div className="space-y-4 sm:space-y-5">
    <PageHeader eyebrow="Marketing" title="Campaigns" description="What each campaign cost, the leads it brought, and how many were qualified or won.">
      {data.canManage && <div className="flex w-full gap-2 sm:w-auto">
        <Link href="/workspace/marketing/ad-accounts" className={cn(buttonVariants({ variant: "outline" }), "flex-1 sm:flex-none")}><Link2 aria-hidden="true" />Ad accounts</Link>
        <div className="flex-1 sm:flex-none [&>button]:w-full"><CampaignDialog organizationId={data.organization.id} owners={data.owners} /></div>
      </div>}
    </PageHeader>
    <div className="space-y-2">
      <CampaignFilters period={period} filters />
      <p className="text-xs text-muted-foreground">{shortDate(period.from)} – {shortDate(period.to)} · leads created in these days (Dubai time), and the share of spend in them.</p>
    </div>
    <Figures figures={totals} />
    <DealFigures deals={data.deals?.total ?? null} spend={totals.spend} failed={data.dealsFailed} />
    {rows.length === 0 ? <Card className="py-2"><EmptyState icon={Target} title="No campaigns yet" description="Campaigns appear here as soon as a lead arrives with a campaign (UTM tags, Meta lead ads, WhatsApp ads or the Campaign field on a lead), or when you add one." className="min-h-64" /></Card>
      : <>
        {/* Wide screens: one table, numbers aligned. */}
        <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
          <div className="overflow-x-auto"><table className="w-full min-w-[52rem] text-sm" data-testid="campaigns-table"><caption className="sr-only">Campaigns for the chosen days</caption>
            <thead className="border-b bg-muted/30 text-[11px] uppercase tracking-wide text-muted-foreground"><tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">Campaign</th><th scope="col" className="px-3 py-2.5 text-left font-medium">Status</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Spend</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Leads</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Qualified</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Won</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Cost per lead</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Cost per won</th>
              {data.deals && <><th scope="col" className="px-3 py-2.5 text-right font-medium">Revenue</th><th scope="col" className="px-4 py-2.5 text-right font-medium">Return per AED 1</th></>}
            </tr></thead>
            <tbody className="divide-y">{rows.map(row => <CampaignListRow key={row.key} row={row} period={period} withDeals={Boolean(data.deals)} deals={data.deals?.byKey.get(row.key)} />)}</tbody>
          </table></div>
        </div>
        {/* Phones: a card per campaign. */}
        <ul className="space-y-2 md:hidden" aria-label="Campaigns">{rows.map(row => <CampaignCard key={row.key} row={row} period={period} deals={data.deals?.byKey.get(row.key)} />)}</ul>
      </>}
    <p className="text-[11px] leading-5 text-muted-foreground">Qualified counts leads now at Qualified or a later stage, or won. Spend is never converted between currencies; cost per lead is shown when a campaign&apos;s spend is in one currency. Campaigns found in leads count as active until given a status.</p>
  </div>;
}

function CampaignListRow({ row, period, withDeals, deals }: { row: CampaignRow; period: { from: string; to: string }; withDeals: boolean; deals: CampaignDeals | undefined }) {
  const cost = costs(row);
  const channel = row.channel ? LEAD_CHANNEL_LABELS[row.channel as LeadChannel] ?? row.channel : null;
  return <tr data-testid="campaign-row" className="transition-colors hover:bg-muted/30">
    <th scope="row" className="max-w-96 px-4 py-2.5 text-left font-normal">
      <Link href={campaignHref(row.key, period)} className="block truncate font-medium hover:underline" title={row.name}>{row.name}</Link>
      <span className="flex min-w-0 items-center gap-2 truncate text-[11px] text-muted-foreground"><PlatformMarker platform={row.platform} />{channel && <span className="truncate">· {channel}</span>}</span></th>
    <td className="whitespace-nowrap px-3 py-2.5"><StatusPill status={row.status} /></td>
    <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">{spendText(row.spend)}</td>
    <td className="px-3 py-2.5 text-right tabular-nums">{count(row.leads)}</td>
    <td className="px-3 py-2.5 text-right tabular-nums">{count(row.qualified)}</td>
    <td className="px-3 py-2.5 text-right tabular-nums">{count(row.won)}</td>
    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{costText(cost.perLead, cost.currency)}</td>
    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{costText(cost.perWon, cost.currency)}</td>
    {withDeals && <><td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{deals && dealCount(deals.won) ? <>{formatMoney(deals.earned, "AED")}<span className="block text-[11px] text-muted-foreground">{dealsText(dealCount(deals.won))}</span></> : "—"}</td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{returnText(deals, row.spend)}</td></>}
  </tr>;
}

function CampaignCard({ row, period, deals }: { row: CampaignRow; period: { from: string; to: string }; deals: CampaignDeals | undefined }) {
  const cost = costs(row);
  return <li data-testid="campaign-card"><Link href={campaignHref(row.key, period)} className="block rounded-xl border bg-card p-3.5 transition-colors active:bg-muted/40">
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={row.name}>{row.name}</p>
        <p className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground"><PlatformMarker platform={row.platform} /><StatusPill status={row.status} /></p>
      </div>
      <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </div>
    <dl className="mt-3 grid grid-cols-4 gap-2 border-t pt-3 text-center">
      <div className="col-span-2 text-left"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Spend</dt><dd className="truncate text-sm font-semibold tabular-nums">{spendText(row.spend)}</dd></div>
      <div><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Leads</dt><dd className="text-sm font-semibold tabular-nums">{count(row.leads)}</dd></div>
      <div><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Won</dt><dd className="text-sm font-semibold tabular-nums">{count(row.won)}</dd></div>
    </dl>
    {cost.perLead !== null && <p className="mt-2 text-[11px] text-muted-foreground">Cost per lead <span className="font-medium tabular-nums text-foreground">{costText(cost.perLead, cost.currency)}</span>{row.qualified ? ` · ${count(row.qualified)} qualified` : ""}</p>}
    {deals && dealCount(deals.won) > 0 && <p className="mt-1 text-[11px] text-muted-foreground">Revenue <span className="font-medium tabular-nums text-foreground">{formatMoney(deals.earned, "AED")}</span> from {dealsText(dealCount(deals.won))}</p>}
  </Link></li>;
}

export function CampaignDetail({ data }: { data: CampaignPageData }) {
  const { row, record, period } = data;
  const cost = costs(row);
  const values = record ? { ...record } : null;
  const defaultCurrency = record?.currency ?? row.spend[0]?.currency ?? "AED";
  const budget = record?.budgetMinor != null ? formatMoney(record.budgetMinor, record.currency) : null;
  const details: Array<[string, string | null]> = record ? [
    ["Status", CAMPAIGN_STATUS_LABELS[record.status]], ["Platform", platformLabel(record.platform)], ["Starts", record.startsOn], ["Ends", record.endsOn],
    ["Planned budget", budget], ["Owner", record.ownerName], ["Meta campaign ID", record.metaCampaignId], ["Google campaign ID", record.googleCampaignId], ["TikTok campaign ID", record.tiktokCampaignId],
  ] : [];
  return <div className="space-y-4 sm:space-y-5" data-testid="campaign-detail">
    <Link href={`/workspace/marketing?from=${period.from}&to=${period.to}`} className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" aria-hidden="true" />Back to campaigns</Link>
    <PageHeader eyebrow="Campaign" title={row.name} description={`Grouped as “${row.key}”: leads whose campaign has this name, in any spelling.`}>
      <div className="flex w-full gap-2 sm:w-auto">
        <Link href={`/leads?campaign=${encodeURIComponent(row.key)}&range=ALL`} className={cn(buttonVariants({ variant: "outline" }), "flex-1 sm:flex-none")}>View leads</Link>
        {data.canManage && record && values && <div className="flex-1 sm:flex-none [&>button]:w-full"><CampaignDialog organizationId={data.organization.id} owners={data.owners} campaign={values} trigger="Edit details" /></div>}
      </div>
    </PageHeader>
    <CampaignFilters period={period} />
    <Figures figures={row} />
    <DealFigures deals={data.deals} spend={row.spend} failed={data.dealsFailed} />
    {budget && row.spend.length === 1 && row.spend[0].currency === record?.currency && <p className="text-xs text-muted-foreground">Spent {spendText(row.spend)} of a planned {budget} in these days.</p>}
    <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1fr_20rem]">
      <Card><CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Spend</h2>
          {data.canManage && <SpendDialog organizationId={data.organization.id} campaign={{ id: record?.id ?? null, key: row.key }} defaultCurrency={defaultCurrency} />}</div>
        {!record || record.entries.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No spend entered yet.{data.canManage ? " Add what the campaign cost, for any period; reports count the share inside the days they show." : ""}</p>
          : <div className="-mx-1 overflow-x-auto"><table className="w-full text-sm" data-testid="spend-table"><caption className="sr-only">Spend entries</caption>
            <thead className="border-b text-[11px] uppercase tracking-wide text-muted-foreground"><tr><th scope="col" className="px-2 py-2 text-left font-medium">Period</th><th scope="col" className="px-2 py-2 text-right font-medium">Amount</th><th scope="col" className="hidden px-2 py-2 text-left font-medium sm:table-cell">Source</th><th scope="col" className="px-2 py-2"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y">{record.entries.map(entry => <tr key={entry.id} data-testid="spend-row">
              <td className="px-2 py-2"><span className="whitespace-nowrap">{entry.spentFrom === entry.spentTo ? entry.spentFrom : `${entry.spentFrom} – ${entry.spentTo}`}</span>
                <span className="block text-[11px] text-muted-foreground sm:hidden">{entry.source === "MANUAL" ? "By hand" : entry.source.charAt(0) + entry.source.slice(1).toLowerCase()}</span>
                {entry.note && <span className="block max-w-64 truncate text-[11px] text-muted-foreground" title={entry.note}>{entry.note}</span>}</td>
              <td className="whitespace-nowrap px-2 py-2 text-right font-medium tabular-nums">{formatMoney(entry.amountMinor, entry.currency)}</td>
              <td className="hidden px-2 py-2 text-xs text-muted-foreground sm:table-cell">{entry.source === "MANUAL" ? "By hand" : entry.source.charAt(0) + entry.source.slice(1).toLowerCase()}</td>
              <td className="whitespace-nowrap px-2 py-2 text-right">{data.canManage && entry.source === "MANUAL" && <div className="flex justify-end gap-1">
                <SpendDialog organizationId={data.organization.id} campaign={{ id: record.id, key: row.key }} entry={entry} defaultCurrency={entry.currency} />
                <DeleteSpendButton organizationId={data.organization.id} spendId={entry.id} /></div>}</td>
            </tr>)}</tbody></table></div>}
      </CardContent></Card>
      <div className="space-y-4 sm:space-y-5">
        <Card><CardContent className="space-y-2 p-4 sm:p-5"><h2 className="font-semibold">Details</h2>
          {record ? <dl className="divide-y text-sm">{details.filter(([, value]) => value && value !== "—").map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-1.5"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right text-xs font-medium">{value}</dd></div>)}</dl>
            : <p className="text-sm text-muted-foreground">Found in leads. {data.canManage ? "Adding spend gives it a record, then you can add its details." : ""}</p>}
          {record?.notes && <p className="whitespace-pre-wrap break-words rounded-md bg-muted/40 p-2 text-xs">{record.notes}</p>}
        </CardContent></Card>
        <Card><CardContent className="space-y-2 p-4 sm:p-5"><div className="flex items-baseline justify-between"><h2 className="font-semibold">Leads by channel</h2><p className="text-[11px] text-muted-foreground">All time</p></div>
          {data.channels.length === 0 ? <p className="text-sm text-muted-foreground">No leads yet.</p>
            : <ul className="divide-y text-sm">{data.channels.map(item => <li key={item.channel} className="flex justify-between py-1.5"><span>{LEAD_CHANNEL_LABELS[item.channel as LeadChannel] ?? item.channel}</span><span className="tabular-nums text-muted-foreground">{item.leads}</span></li>)}</ul>}
        </CardContent></Card>
        {cost.perWon !== null && <p className="text-xs text-muted-foreground">Cost per won lead: {costText(cost.perWon, cost.currency)}</p>}
      </div>
    </div>
  </div>;
}
