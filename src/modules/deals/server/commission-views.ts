import "server-only";

import { csvCell } from "@/modules/lead-capture/source-report";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { DEFAULT_VAT_BPS, FEE_PAYER_LABELS, FEE_STATUS_LABELS, FEE_STATUSES, formatPercent, SHARE_STATUS_LABELS, SHARE_STATUSES, type FeePayer, type FeeStatus, type ShareStatus } from "../commission";
import { DEAL_TYPE_LABELS, dealReference, formatPrice, type DealStatus, type DealType } from "../model";
import type { CommissionSetup, DealCommission, Fee, FeeChange, FinanceDeal, FinancePageData } from "../types";
import { financeFiltersSchema } from "../validation";
import { asServer, isAdministrator, sdk, type Context } from "./data";
import { dealMembers, propertyName, who } from "./views";

/*
 * Reading commission. Owners and administrators read whole fees; everyone else only the amount and status of their own
 * shares. The two go through different database operations, so a total or a colleague's share is never even loaded
 * for an agent.
 */

const PAGE_SIZE = 25, EXPORT_LIMIT = 5_000;
const NOBODY = "00000000-0000-0000-0000-000000000000";
const actor = (context: Context) => ({ organizationId: context.organizationId, actorUid: context.request.user.uid });
const money = (value: string | number | null | undefined) => Number(value ?? 0);

type FeeRow = Awaited<ReturnType<typeof sdk.dealFees>>["data"]["fees"][number];
export function feeView(row: FeeRow): Fee {
  return {
    id: canonicalUuid(row.id), payer: row.payer, rateBps: row.rateBps ?? null, base: money(row.baseMinor), amount: money(row.amountMinor), vatBps: row.vatBps, vat: money(row.vatMinor),
    partnerName: row.partnerName ?? null, partnerBps: row.partnerBps, partner: money(row.partnerMinor), agents: money(row.agentsMinor), agency: money(row.agencyMinor), status: row.status,
    invoiceReference: row.invoiceReference ?? null, invoicedOn: row.invoicedOn ?? null, receivedOn: row.receivedOn ?? null, revision: row.revision,
    shares: row.shares.map(share => ({ id: canonicalUuid(share.id), membershipId: canonicalUuid(share.membershipId), name: who(share.membership), bps: share.shareBps, amount: money(share.amountMinor), status: share.status, paidOn: share.paidOn ?? null }))
      // The database gives them in no useful order: the largest share first, then by name.
      .sort((one, other) => other.bps - one.bps || one.name.localeCompare(other.name)),
  };
}

export const loadDealFees = (context: Context, dealId: string) => asServer("DealFees", dc => sdk.dealFees(dc, { ...actor(context), dealId }));

/** One line of the owner's record of changes, from what the service stored with it. */
function feeChange(row: { id: string; metadata?: unknown; createdAt: string; actor?: { displayName: string } | null }): FeeChange {
  const m = (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<string, unknown>;
  const text = (value: unknown) => typeof value === "string" ? value : "", payer = FEE_PAYER_LABELS[m.payer as FeePayer]?.toLowerCase() ?? "client", name = `Fee from the ${payer}`;
  const amount = typeof m.amount === "number" ? formatPrice(m.amount) : null, before = typeof m.amountBefore === "number" ? formatPrice(m.amountBefore) : null;
  const words: Record<string, string> = {
    CREATED: `${name} added${amount ? `: ${amount}` : ""}.`, REMOVED: `${name} removed${amount ? ` (${amount})` : ""}.`,
    UPDATED: `${name} changed${amount && before && amount !== before ? ` from ${before} to ${amount}` : ""}.`,
    STATUS: `${name} marked ${FEE_STATUS_LABELS[m.to as FeeStatus]?.toLowerCase() ?? "changed"}.`,
    SHARE: `${text(m.agent) || "An agent"}'s share${amount ? ` of ${amount}` : ""} marked ${SHARE_STATUS_LABELS[m.to as ShareStatus]?.toLowerCase() ?? "changed"}.`,
  };
  return { id: canonicalUuid(row.id), text: words[text(m.change)] ?? "Commission changed.", reason: text(m.reason) || null, actor: row.actor?.displayName ?? "A member", createdAt: row.createdAt };
}

export async function getDealCommission(context: Context, dealId: string): Promise<DealCommission> {
  if (!isAdministrator(context)) {
    const { shares } = await asServer("MyDealShares", dc => sdk.myDealShares(dc, { ...actor(context), dealId }));
    return { view: "OWN", shares: shares.map(row => ({ id: canonicalUuid(row.id), amount: money(row.amountMinor), status: row.status, paidOn: row.paidOn ?? null })) };
  }
  const data = await loadDealFees(context, dealId);
  return {
    view: "ALL", fees: data.fees.map(feeView), vatBps: data.settings?.vatRegistered === false ? 0 : DEFAULT_VAT_BPS,
    usual: Object.fromEntries(data.defaults.map(row => [canonicalUuid(row.membershipId), row.shareBps])), changes: data.changes.map(feeChange),
  };
}

type DealRow = { id: string; dealType: DealType; status: DealStatus; lead: { fullName: string }; propertyText?: string | null; property?: Parameters<typeof propertyName>[0] | null };
function financeDeal(deal: DealRow): FinanceDeal {
  const id = canonicalUuid(deal.id);
  return { dealId: id, reference: dealReference(id), type: deal.dealType, dealStatus: deal.status, client: deal.lead.fullName, property: deal.property ? propertyName(deal.property) : deal.propertyText ?? "No property" };
}

type Params = Record<string, string | string[] | undefined>;
async function finance(context: Context, params: Params, limit: number, offset: number) {
  const one = (key: string) => typeof params[key] === "string" ? (params[key] as string).trim() : "";
  const everything = isAdministrator(context), statuses: readonly string[] = everything ? FEE_STATUSES : SHARE_STATUSES;
  const checked = financeFiltersSchema.parse({ agent: one("agent"), from: one("from"), to: one("to") });
  const filters = { status: statuses.includes(one("status")) ? one("status") : "", agent: everything ? checked.agent : "", from: checked.from, to: checked.to };
  const period = { ...(filters.from ? { from: filters.from } : {}), ...(filters.to ? { to: filters.to } : {}) };
  if (!everything) {
    const data = await asServer("MyShares", dc => sdk.myShares(dc, { ...actor(context), ...period, ...(filters.status ? { status: filters.status as sdk.DealShareStatus } : {}), limit, offset }));
    return {
      view: "OWN" as const, filters, shares: data.shares.map(row => ({ id: canonicalUuid(row.id), amount: money(row.amountMinor), status: row.status, paidOn: row.paidOn ?? null, ...financeDeal(row.deal) })),
      totals: data.totals.map(row => ({ status: row.status, count: row.count, amount: money(row.amount) })), total: data.totals.reduce((sum, row) => sum + row.count, 0),
    };
  }
  const scope = { ...actor(context), ...period, ...(filters.status ? { status: filters.status as sdk.DealFeeStatus } : {}), ...(filters.agent ? { membershipId: filters.agent } : {}), everyoneIn: filters.agent ? NOBODY : context.organizationId };
  const [list, sums] = await Promise.all([asServer("FinanceFees", dc => sdk.financeFees(dc, { ...scope, limit, offset })), asServer("FinanceTotals", dc => sdk.financeTotals(dc, scope))]);
  return {
    view: "ALL" as const, filters, fees: list.fees.map(row => ({ ...feeView(row), ...financeDeal(row.deal) })),
    totals: sums.fees.map(row => ({ status: row.status as string, count: row.count, amount: money(row.amount), vat: money(row.vat), agents: money(row.agents), agency: money(row.agency) })),
    dueToAgents: money(sums.shares.find(row => row.status === "DUE")?.amount), total: sums.fees.reduce((sum, row) => sum + row.count, 0),
  };
}

export async function getFinancePageData(params: Params = {}): Promise<FinancePageData> {
  const context = await requireActiveOrganizationRequest();
  const page = typeof params.page === "string" && /^\d{1,4}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1;
  const [data, members] = await Promise.all([finance(context, params, PAGE_SIZE, (page - 1) * PAGE_SIZE), dealMembers(context)]);
  const base = { organizationId: canonicalUuid(context.organizationId), page, pageSize: PAGE_SIZE };
  return data.view === "ALL" ? { ...base, ...data, members } : { ...base, ...data };
}

/** The same rows and the same access as the page, as a spreadsheet file. Amounts are plain numbers in AED. */
export async function financeCsv(context: Context, params: Params) {
  const data = await finance(context, params, EXPORT_LIMIT, 0), aed = (minor: number) => minor / 100;
  const line = (cells: (string | number)[]) => cells.map(csvCell).join(",");
  const deal = (row: FinanceDeal) => [row.reference, DEAL_TYPE_LABELS[row.type], row.client, row.property];
  const rows = data.view === "OWN"
    ? [line(["Deal", "Kind", "Client", "Property", "Your share (AED)", "Status", "Paid on"]), ...data.shares.map(row => line([...deal(row), aed(row.amount), SHARE_STATUS_LABELS[row.status], row.paidOn ?? ""]))]
    : [
      line(["Deal", "Kind", "Client", "Property", "Paid by", "Fee (AED)", "VAT (AED)", "Total (AED)", "Partner broker", "Partner share (AED)", "Agents (AED)", "Agent shares", "Agency (AED)", "Status", "Invoice", "Invoiced on", "Received on"]),
      ...data.fees.map(row => line([...deal(row), FEE_PAYER_LABELS[row.payer], aed(row.amount), aed(row.vat), aed(row.amount + row.vat), row.partnerName ?? "", aed(row.partner), aed(row.agents),
        row.shares.map(share => `${share.name}: ${aed(share.amount)} (${formatPercent(share.bps)}, ${SHARE_STATUS_LABELS[share.status].toLowerCase()})`).join("; "), aed(row.agency), FEE_STATUS_LABELS[row.status], row.invoiceReference ?? "", row.invoicedOn ?? "", row.receivedOn ?? ""])),
    ];
  if (data.total > EXPORT_LIMIT) rows.push("", line([`Only the newest ${EXPORT_LIMIT} of ${data.total} rows are in this file. Choose a shorter period for the rest.`]));
  // The mark at the start makes Excel read names in Arabic and other scripts correctly.
  return { csv: `\uFEFF${rows.join("\r\n")}\r\n`, fileName: `estateos-commission-${new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10)}.csv` };
}

export async function getCommissionSetup(): Promise<CommissionSetup> {
  const context = await requireActiveOrganizationRequest();
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only an owner or administrator can open commission settings.");
  const data = await asServer("CommissionSetup", dc => sdk.commissionSetup(dc, actor(context)));
  const usual = new Map(data.defaults.map(row => [canonicalUuid(row.membershipId), row.shareBps]));
  return {
    organizationId: canonicalUuid(context.organizationId), vatRegistered: data.settings?.vatRegistered !== false,
    members: data.members.map(row => ({ id: canonicalUuid(row.id), name: who(row), email: row.email, role: row.role, usualBps: usual.get(canonicalUuid(row.id)) ?? null })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
