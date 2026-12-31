import "server-only";

import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { escapeLeadSearch } from "@/modules/leads/validation";
import { calendarDate } from "@/modules/dashboard/dashboard-model";
import { DEAL_DUES, dueWindow, type DealDue } from "../insights";
import { DEAL_STATUSES, DEAL_TYPES, dealReference, isRefusal, LEAD_CLOSED, planCreate, propertyStatusLabel, type DealLostReason, type DealStage, type DealStatus, type DealType } from "../model";
import type { DealCard, DealDetail, DealMember, DealPageData, DealsPageData, LeadDealsData, PropertyChoice } from "../types";
import { dealIdSchema } from "../validation";
import { getDealCommission } from "./commission-views";
import { asServer, isAdministrator, sdk, type Context } from "./data";
import { getDealDocuments } from "./documents";

/* Reading deals: the board and list, one deal, and the deals of a lead or a property. */

const PAGE_SIZE = 25;
const BOARD_LIMIT = 300;
const WON_DAYS = 30;

type CardRow = Awaited<ReturnType<typeof sdk.listDeals>>["data"]["deals"][number];
type PropertyRow = { propertyReference: string; unitNumber?: string | null; community?: string | null; project?: { projectName: string } | null };
export const who = (membership: { id: string; email: string; userProfile?: { displayName: string } | null }) => membership.userProfile?.displayName || membership.email;
export const propertyName = (row: PropertyRow) => [row.propertyReference, [row.unitNumber && `Unit ${row.unitNumber}`, row.project?.projectName ?? row.community].filter(Boolean).join(", ")].filter(Boolean).join(" · ");

export function dealCard(row: CardRow): DealCard {
  const id = canonicalUuid(row.id);
  return {
    id, reference: dealReference(id), type: row.dealType, status: row.status, stage: row.stage, stageChangedAt: row.stageChangedAt, revision: row.revision,
    leadId: canonicalUuid(row.leadId), client: row.lead.fullName, property: row.property ? propertyName(row.property) : row.propertyText ?? "No property", propertyId: row.propertyId ? canonicalUuid(row.propertyId) : null,
    price: Number(row.priceMinor), currency: row.currency, expectedCompletion: row.expectedCompletion ?? null, agentId: canonicalUuid(row.responsibleMembershipId), agent: who(row.responsibleMembership),
    winRequested: Boolean(row.winRequestedAt), closedAt: row.closedAt ?? null, updatedAt: row.updatedAt,
  };
}

/** Everyone a deal can be given to. Owners and administrators only; the database refuses anyone else. */
export async function dealMembers(context: Context): Promise<DealMember[]> {
  if (!isAdministrator(context)) return [];
  const { members } = await asServer("DealAgents", dc => sdk.dealAgents(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid }));
  return members.map(row => ({ id: canonicalUuid(row.id), name: who(row), email: row.email })).sort((a, b) => a.name.localeCompare(b.name));
}

type Params = Record<string, string | string[] | undefined>;
const single = (params: Params, key: string) => typeof params[key] === "string" ? (params[key] as string).trim() : "";

export async function getDealsPageData(params: Params = {}): Promise<DealsPageData> {
  const context = await requireActiveOrganizationRequest();
  const administers = isAdministrator(context);
  const view = single(params, "view") === "list" ? "list" : "board";
  const type = DEAL_TYPES.includes(single(params, "type") as DealType) ? single(params, "type") as DealType : "";
  const status = DEAL_STATUSES.includes(single(params, "status") as DealStatus) ? single(params, "status") as DealStatus : "";
  const chosen = dealIdSchema.safeParse(single(params, "agent")).data ?? "";
  // Everyone else can only narrow the list to the deals they are responsible for themselves (the dashboard links to that).
  const agent = administers || (chosen && canonicalUuid(chosen) === canonicalUuid(context.membership.id)) ? chosen : "";
  const due = view === "list" && DEAL_DUES.includes(single(params, "due") as DealDue) ? single(params, "due") as DealDue : "";
  const search = single(params, "q").slice(0, 100);
  const page = /^\d{1,3}$/.test(single(params, "page")) ? Math.max(1, Number(single(params, "page"))) : 1;
  const scope = { organizationId: context.organizationId, actorUid: context.request.user.uid, search: escapeLeadSearch(search), ...(agent ? { responsibleMembershipId: agent } : {}) };
  const boardType: DealType = type || "OFF_PLAN_SALE";
  const base = { organizationId: canonicalUuid(context.organizationId), administers, view, type: boardType, filters: { type, status: due ? "OPEN" : status, due, agent, search }, page, pageSize: PAGE_SIZE } as const;
  const membersPromise = dealMembers(context);
  if (view === "board") {
    const [members, data] = await Promise.all([membersPromise, asServer("DealBoard", dc => sdk.dealBoard(dc, { ...scope, dealType: boardType as sdk.DealType, wonSince: new Date(Date.now() - WON_DAYS * 86_400_000).toISOString() }))]);
    const deals = [...data.open, ...data.won].map(dealCard);
    return { ...base, members, deals, total: deals.length, boardFull: data.open.length >= BOARD_LIMIT };
  }
  const [members, data] = await Promise.all([membersPromise, asServer("ListDeals", dc => sdk.listDeals(dc, { ...scope, ...(type ? { dealType: type as sdk.DealType } : {}), ...(due ? { status: "OPEN" as sdk.DealStatus, ...dueWindow(due, calendarDate(new Date())) } : status ? { status: status as sdk.DealStatus } : {}), limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }))]);
  return { ...base, members, deals: data.deals.map(dealCard), total: data.total[0]?.count ?? 0, boardFull: false };
}

export interface DealFilters {
  search: string; status?: DealStatus; type?: DealType; stage?: DealStage; agentId?: string; minimumPriceMinor?: string; maximumPriceMinor?: string; expectedFrom?: string; expectedTo?: string;
}
/** The deals the person may see, narrowed by filters (the Copilot's search). The same query as the list, so the same access. */
export async function findDeals(context: Context, filters: DealFilters, limit: number, offset: number): Promise<{ rows: DealCard[]; total: number }> {
  const { search, status, type, stage, agentId, ...range } = filters;
  const given = Object.fromEntries(Object.entries(range).filter(([, value]) => value !== undefined));
  const data = await asServer("ListDeals", dc => sdk.listDeals(dc, {
    organizationId: context.organizationId, actorUid: context.request.user.uid, search: escapeLeadSearch(search), ...given,
    ...(status ? { status: status as sdk.DealStatus } : {}), ...(type ? { dealType: type as sdk.DealType } : {}), ...(stage ? { stage: stage as sdk.DealStage } : {}), ...(agentId ? { responsibleMembershipId: agentId } : {}), limit, offset,
  }));
  return { rows: data.deals.map(dealCard), total: data.total[0]?.count ?? 0 };
}

/** One deal as the database holds it; not found when the person may not open it. */
export async function loadDeal(context: Context, value: string) {
  const id = dealIdSchema.safeParse(value);
  if (!id.success) throw new WorkspaceError("NOT_FOUND", 404, "This deal was not found.");
  const data = await asServer("GetDeal", dc => sdk.getDeal(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, id: id.data }));
  if (!data.deal) throw new WorkspaceError("NOT_FOUND", 404, "This deal was not found, or it belongs to a colleague.");
  return { id: id.data, deal: data.deal, stages: data.stages };
}
/** Someone with only a share in a deal may read it; the database refuses their changes as well. */
export const canEditDeal = (context: Context, deal: { responsibleMembershipId: string }) => isAdministrator(context) || canonicalUuid(deal.responsibleMembershipId) === canonicalUuid(context.membership.id);
export async function loadDealToChange(context: Context, value: string) {
  const loaded = await loadDeal(context, value);
  if (!canEditDeal(context, loaded.deal)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only the responsible agent, an owner or an administrator can change this deal.");
  return loaded;
}
export type LoadedDeal = Awaited<ReturnType<typeof loadDeal>>;
/** A deal can outlive its agent's access to the lead, when the lead is given to someone else. */
export const canOpenLead = (context: Context, lead: { assignedMembership?: { userProfileUid?: string | null } | null }) => isAdministrator(context) || lead.assignedMembership?.userProfileUid === context.request.user.uid;

export function dealDetail(context: Context, { deal }: LoadedDeal): DealDetail {
  const card = dealCard(deal), canOpen = canOpenLead(context, deal.lead);
  const otherOpen = deal.lead.deals_on_lead.some(row => row.status === "OPEN" && canonicalUuid(row.id) !== card.id);
  return {
    ...card, propertyText: deal.propertyText ?? null, propertyStatus: deal.property?.inventoryStatus ?? null, propertyHeld: deal.propertyHeld,
    deposit: deal.depositMinor === null || deal.depositMinor === undefined ? null : Number(deal.depositMinor), notes: deal.notes ?? null, lostReason: (deal.lostReason ?? null) as DealLostReason | null,
    winRequestedBy: deal.winRequestedBy?.displayName ?? null, winRequestedAt: deal.winRequestedAt ?? null, createdAt: deal.createdAt, createdBy: deal.createdBy.displayName,
    canEdit: canEditDeal(context, deal),
    lead: {
      // Contact details follow access to the lead itself.
      status: deal.lead.status, phone: canOpen ? deal.lead.phone ?? null : null, email: canOpen ? deal.lead.email ?? null : null, canOpen,
      canLose: canOpen && !deal.lead.archivedAt && !LEAD_CLOSED.includes(deal.lead.status) && !otherOpen,
    },
    parties: deal.parties.map(row => ({ id: canonicalUuid(row.id), role: row.role, name: row.name, company: row.company ?? null, phone: row.phone ?? null, email: row.email ?? null })),
    events: deal.events.map(row => ({ id: canonicalUuid(row.id), kind: row.kind, note: row.note ?? null, metadata: row.metadata && typeof row.metadata === "object" ? row.metadata as Record<string, unknown> : {}, createdAt: row.createdAt, actor: row.actor.displayName })),
  };
}
export async function getDealPageData(id: string): Promise<DealPageData> {
  const context = await requireActiveOrganizationRequest();
  // The deal first: someone who may not open it learns nothing about its commission either.
  const loaded = await loadDeal(context, id);
  const [members, commission, documents] = await Promise.all([dealMembers(context), getDealCommission(context, loaded.id), getDealDocuments(context, loaded)]);
  return { organizationId: canonicalUuid(context.organizationId), administers: isAdministrator(context), members, deal: dealDetail(context, loaded), commission, documents };
}

type ChoiceRow = PropertyRow & { id: string; inventoryStatus: string; marketType: string; referencePriceMinor?: string | null };
const choice = (row: ChoiceRow): PropertyChoice => ({
  id: canonicalUuid(row.id), label: propertyName(row), detail: propertyStatusLabel(row.inventoryStatus), status: row.inventoryStatus,
  price: row.referencePriceMinor ? Number(row.referencePriceMinor) : null, offPlan: row.marketType === "OFF_PLAN",
});
/** Inventory the person may put on a deal: all for owners and administrators, their own for agents, none for managers. */
export async function searchDealProperties(context: Context, query: Record<string, string>) {
  const data = await asServer("DealPropertyChoices", dc => sdk.dealPropertyChoices(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, search: escapeLeadSearch((query.search ?? "").trim().slice(0, 100)), limit: 20 }));
  return { properties: data.properties.map(choice) };
}

export async function loadLeadDeals(context: Context, value: string) {
  const id = dealIdSchema.safeParse(value);
  if (!id.success) throw new WorkspaceError("NOT_FOUND", 404, "This lead was not found.");
  const data = await asServer("LeadDeals", dc => sdk.leadDeals(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, leadId: id.data }));
  if (!data.lead) throw new WorkspaceError("NOT_FOUND", 404, "This lead was not found.");
  return { leadId: id.data, lead: data.lead, deals: data.deals, stages: data.stages };
}
export async function getLeadDeals(leadId: string): Promise<LeadDealsData> {
  const context = await requireActiveOrganizationRequest();
  const [{ lead, deals, leadId: id }, members] = await Promise.all([loadLeadDeals(context, leadId), dealMembers(context)]);
  const own = canonicalUuid(context.membership.id), administers = isAdministrator(context), assigned = lead.assignedMembershipId ? canonicalUuid(lead.assignedMembershipId) : null;
  const plan = planCreate({ status: lead.status, archived: Boolean(lead.archivedAt) });
  // Managers do not work with inventory, and agents only with properties assigned to them.
  const usable = lead.property && !lead.property.archivedAt && ["AVAILABLE", "RESERVED"].includes(lead.property.inventoryStatus)
    && (administers || (context.membership.role === "AGENT" && lead.property.assignedMembership?.userProfileUid === context.request.user.uid));
  return {
    organizationId: canonicalUuid(context.organizationId), administers, members, leadId: id, leadName: lead.fullName, leadStatus: lead.status, blocked: isRefusal(plan) ? plan.refused : null,
    suggestion: {
      type: lead.transactionType === "RENT" ? "RENTAL" : lead.property?.marketType === "OFF_PLAN" ? "OFF_PLAN_SALE" : "READY_SALE",
      price: lead.property?.referencePriceMinor ? Number(lead.property.referencePriceMinor) : null,
      agentId: administers && assigned && members.some(member => member.id === assigned) ? assigned : own,
      property: usable && lead.property ? choice(lead.property) : null,
    },
    deals: deals.map(dealCard),
  };
}
export async function getPropertyDeals(propertyId: string): Promise<DealCard[]> {
  const context = await requireActiveOrganizationRequest();
  // The page passes the ID as the database returns it, without dashes.
  const id = dealIdSchema.safeParse(canonicalUuid(propertyId));
  if (!id.success) throw new WorkspaceError("NOT_FOUND", 404, "This property is not available.");
  const { deals } = await asServer("PropertyDeals", dc => sdk.propertyDeals(dc, { organizationId: context.organizationId, actorUid: context.request.user.uid, propertyId: id.data }));
  return deals.map(dealCard);
}
