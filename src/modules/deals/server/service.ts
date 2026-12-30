import "server-only";

import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { DEAL_LOST_LABELS, DEAL_STAGE_LABELS, dealReference, formatPrice, isRefusal, MAX_HELD_LISTINGS, planCreate, planMove, type DealMove, type DealPlan } from "../model";
import { approvalSchema, createDealSchema, dealAgentSchema, dealIdSchema, dealNoteSchema, dealPartySchema, moveDealSchema, updateDealSchema } from "../validation";
import { asServer, isAdministrator, sdk, type Context } from "./data";
import { canOpenLead, dealCard, loadDealToChange, loadLeadDeals, type LoadedDeal } from "./views";

/*
 * Changing deals. Each change reads the deal as the person may see it, works out the whole effect with the rules in
 * ../model.ts, and writes it in one database transaction that checks access and every starting state again.
 */

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new WorkspaceError("VALIDATION_ERROR", 400, result.error.issues[0].message);
  return result.data;
}
function accept<T extends object>(plan: T): Exclude<T, { refused: string }> {
  if (isRefusal(plan)) throw new WorkspaceError("CONFLICT", 409, plan.refused);
  return plan as Exclude<T, { refused: string }>;
}
const changedMeanwhile = () => new WorkspaceError("CONFLICT", 409, "Someone else changed this deal. Reload it and try again.");
export const actor = (context: Context) => ({ organizationId: context.organizationId, actorUid: context.request.user.uid });
const actorName = (context: Context) => context.request.user.email ?? "A colleague";

/** The pipeline stage the lead moves to, in its own pipeline; a lead from before pipelines uses the standard one. */
const STANDARD_PIPELINE = "00000000-0000-4000-8000-000000000100";
type StageRow = { id: string; pipelineId: string; status: string };
function leadChange(lead: { status: string; pipelineId?: string | null; pipelineStageId?: string | null }, change: DealPlan["lead"], stages: StageRow[]) {
  if (!change) return {};
  const pipelineId = lead.pipelineId ? canonicalUuid(lead.pipelineId) : STANDARD_PIPELINE;
  const stage = stages.find(row => canonicalUuid(row.pipelineId) === pipelineId && row.status === change.to);
  if (!stage) throw new WorkspaceError("CONFLICT", 409, "This lead's pipeline has no matching stage. Check the pipeline settings first.");
  return {
    changeLead: true, leadFrom: change.from as sdk.LeadStatus, leadTo: change.to as sdk.LeadStatus, leadPipelineId: pipelineId, leadStageId: canonicalUuid(stage.id), leadPreviousStageId: lead.pipelineStageId ? canonicalUuid(lead.pipelineStageId) : null,
    leadMetadata: { previousStatus: change.from, status: change.to, source: "DEAL" },
  };
}
/** An in-app notification for the deal's agent, unless they are the one acting. */
export function notice(context: Context, membershipId: string, title: string, body: string) {
  return canonicalUuid(membershipId) === canonicalUuid(context.membership.id) ? {} : { notify: true, notifyMembershipId: canonicalUuid(membershipId), noticeTitle: title.slice(0, 160), noticeBody: body.slice(0, 500) };
}

export async function createDeal(context: Context, body: unknown) {
  const input = parse(createDealSchema, body);
  const { lead, stages } = await loadLeadDeals(context, input.leadId);
  const plan = accept(planCreate({ status: lead.status, archived: Boolean(lead.archivedAt) }));
  const own = canonicalUuid(context.membership.id), responsible = input.responsibleMembershipId ?? own;
  if (responsible !== own && !isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only an owner or administrator can give a deal to someone else.");
  const id = randomUUID();
  await asServer("CreateDeal", dc => sdk.createDeal(dc, {
    ...actor(context), id, leadId: input.leadId, dealType: input.type as sdk.DealType, propertyId: input.propertyId, propertyText: input.propertyText, priceMinor: String(input.price), depositMinor: input.deposit === null ? null : String(input.deposit),
    expectedCompletion: input.expectedCompletion, notes: input.notes, responsibleMembershipId: responsible, metadata: { dealId: id, reference: dealReference(id), type: input.type, price: input.price },
    ...leadChange(lead, plan.lead, stages), ...notice(context, responsible, "You have a new deal", `${dealReference(id)} for ${lead.fullName}, ${formatPrice(input.price)}.`),
  }));
  return { id };
}

export async function updateDeal(context: Context, dealId: string, body: unknown) {
  const input = parse(updateDealSchema, body), { id, deal } = await loadDealToChange(context, dealId), now = dealCard(deal);
  if (deal.status !== "OPEN") throw new WorkspaceError("CONFLICT", 409, "This deal is closed. An owner or administrator can reopen it.");
  const before = { type: deal.dealType, property: now.propertyId ?? deal.propertyText ?? null, price: now.price, deposit: deal.depositMinor === null || deal.depositMinor === undefined ? null : Number(deal.depositMinor), completion: deal.expectedCompletion ?? null, notes: deal.notes ?? null };
  const after = { type: input.type, property: input.propertyId ?? input.propertyText, price: input.price, deposit: input.deposit, completion: input.expectedCompletion, notes: input.notes };
  const changed = (Object.keys(before) as (keyof typeof before)[]).filter(key => before[key] !== after[key]);
  if (!changed.length) return { id };
  if (deal.stage !== "OFFER" && (changed.includes("type") || changed.includes("property"))) throw new WorkspaceError("CONFLICT", 409, "The kind of deal and the property can change only at the Offer stage. Move the deal back to Offer first.");
  await asServer("UpdateDealTerms", dc => sdk.updateDealTerms(dc, {
    ...actor(context), id, revision: input.revision, dealType: input.type as sdk.DealType, propertyId: input.propertyId, propertyText: input.propertyText, priceMinor: String(input.price), depositMinor: input.deposit === null ? null : String(input.deposit),
    expectedCompletion: input.expectedCompletion, notes: input.notes, metadata: { changed, ...(changed.includes("price") ? { priceFrom: before.price, price: after.price } : {}) },
  }));
  return { id };
}

const MOVES = {
  STAGE: { kind: "STAGE_CHANGED", action: "DEAL_STAGE_CHANGED" }, WIN: { kind: "WON", action: "DEAL_WON" }, LOSE: { kind: "LOST", action: "DEAL_LOST" }, REOPEN: { kind: "REOPENED", action: "DEAL_REOPENED" },
} as const;

export async function moveDeal(context: Context, dealId: string, body: unknown) {
  const input = parse(moveDealSchema, body), loaded = await loadDealToChange(context, dealId), { id, deal, stages } = loaded;
  if (deal.revision !== input.revision) throw changedMeanwhile();
  if ((input.action === "WIN" || input.action === "REOPEN") && !isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, input.action === "WIN" ? "Only an owner or administrator can mark a deal won. Ask for approval instead." : "Only an owner or administrator can reopen a deal.");
  if (input.action === "LOSE" && input.loseLead && !canOpenLead(context, deal.lead)) throw new WorkspaceError("PERMISSION_DENIED", 403, "This lead now belongs to a colleague, so you cannot mark it Lost.");
  const move: DealMove = input.action === "STAGE" ? { kind: "STAGE", stage: input.stage } : input.action === "LOSE" ? { kind: "LOSE", loseLead: input.loseLead } : { kind: input.action };
  const others = deal.lead.deals_on_lead.filter(row => canonicalUuid(row.id) !== id);
  const plan = accept(planMove(state(loaded), move, {
    lead: { status: deal.lead.status, archived: Boolean(deal.lead.archivedAt) },
    property: deal.property ? { status: deal.property.inventoryStatus, archived: Boolean(deal.property.archivedAt) } : null,
    listings: (deal.property?.propertyListings_on_property ?? []).filter(row => !row.archivedAt).map(row => ({ id: canonicalUuid(row.id), purpose: row.listingPurpose, status: row.listingStatus })),
    otherOpenDeals: others.filter(row => row.status === "OPEN").length, otherWonDeals: others.filter(row => row.status === "WON").length,
  }));
  const card = dealCard(deal), reason = input.action === "LOSE" ? input.reason : null;
  const metadata = {
    dealId: id, reference: card.reference, from: deal.stage, to: plan.stage, ...(reason ? { reason } : {}),
    ...(plan.property ? { propertyFrom: plan.property.from, propertyTo: plan.property.to } : {}), ...(plan.propertyLeftAs ? { propertyLeftAs: plan.propertyLeftAs } : {}),
  };
  const words = { WIN: "Your deal is won", LOSE: "Your deal fell through", REOPEN: "Your deal was reopened", STAGE: "" }[input.action];
  const ids = plan.listings?.ids ?? [];
  if (ids.length > MAX_HELD_LISTINGS) throw changedMeanwhile();
  await asServer("MoveDeal", dc => sdk.moveDeal(dc, {
    ...actor(context), id, revision: input.revision, status: plan.status as sdk.DealStatus, stage: plan.stage as sdk.DealStage, propertyHeld: plan.propertyHeld, heldListingIds: plan.heldListingIds, leadClosed: plan.leadClosed,
    closedAt: plan.status === "OPEN" ? null : new Date().toISOString(), lostReason: reason, kind: MOVES[input.action].kind as sdk.DealEventKind, action: MOVES[input.action].action as sdk.ActivityKind, note: "note" in input ? input.note : null, metadata, leadId: card.leadId, propertyId: card.propertyId,
    ...leadChange(deal.lead, plan.lead, stages),
    ...(plan.property ? { changeProperty: true, propertyFrom: plan.property.from as sdk.InventoryStatus, propertyTo: plan.property.to as sdk.InventoryStatus, propertyMetadata: { from: plan.property.from, to: plan.property.to, dealId: id } } : {}),
    ...(plan.listings ? {
      changeListings: true, listingIds: ids, listingFrom: plan.listings.from as sdk.ListingStatus, listingTo: plan.listings.to as sdk.ListingStatus,
      listing1: ids.length > 0, listing2: ids.length > 1, listing3: ids.length > 2, listing4: ids.length > 3,
      listingMetadata: { from: plan.listings.from, to: plan.listings.to, dealId: id }, listingPayload: { previousStatus: plan.listings.from, status: plan.listings.to },
    } : {}),
    ...(words ? notice(context, deal.responsibleMembershipId, words, `${card.reference} for ${card.client}${reason ? `: ${DEAL_LOST_LABELS[reason].toLowerCase()}` : ""}.`) : {}),
  }));
  return { id, status: plan.status, stage: plan.stage };
}
const state = ({ deal }: LoadedDeal) => ({ type: deal.dealType, stage: deal.stage, status: deal.status, propertyHeld: deal.propertyHeld, heldListingIds: (deal.heldListingIds ?? []).map(canonicalUuid), leadClosed: deal.leadClosed });

/** An agent asks for the deal to be marked won; an owner or administrator can decline and say why. */
export async function dealApproval(context: Context, dealId: string, body: unknown) {
  const input = parse(approvalSchema, body), { id, deal } = await loadDealToChange(context, dealId), card = dealCard(deal);
  if (deal.revision !== input.revision) throw changedMeanwhile();
  if (input.action === "DECLINE") {
    if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only an owner or administrator can answer this request.");
    if (!deal.winRequestedAt) throw new WorkspaceError("CONFLICT", 409, "Nobody is waiting for an answer on this deal.");
    await asServer("DeclineDealWin", dc => sdk.declineDealWin(dc, { ...actor(context), id, revision: input.revision, note: input.note, ...notice(context, deal.responsibleMembershipId, "Your deal was not approved yet", `${card.reference} for ${card.client}.${input.note ? ` ${input.note}` : ""}`) }));
    return { id };
  }
  if (deal.status !== "OPEN") throw new WorkspaceError("CONFLICT", 409, "This deal is already closed.");
  if (deal.stage === "OFFER") throw new WorkspaceError("CONFLICT", 409, "Move the deal past Offer before asking for approval.");
  if (deal.winRequestedAt) throw new WorkspaceError("CONFLICT", 409, "Approval was already requested.");
  await asServer("RequestDealWin", dc => sdk.requestDealWin(dc, { ...actor(context), id, revision: input.revision, noticeTitle: "A deal is ready to be marked won", noticeBody: `${card.reference} for ${card.client}, ${formatPrice(card.price)}, at ${DEAL_STAGE_LABELS[deal.stage]}. Asked by ${actorName(context)}.`.slice(0, 500) }));
  return { id };
}

export async function changeDealAgent(context: Context, dealId: string, body: unknown) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only an owner or administrator can give a deal to someone else.");
  const input = parse(dealAgentSchema, body), { id, deal } = await loadDealToChange(context, dealId), card = dealCard(deal);
  if (card.agentId === input.membershipId) return { id };
  const { members } = await asServer("DealAgents", dc => sdk.dealAgents(dc, actor(context)));
  const member = members.find(row => canonicalUuid(row.id) === input.membershipId);
  if (!member) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose an active member of your company.");
  await asServer("ChangeDealAgent", dc => sdk.changeDealAgent(dc, {
    ...actor(context), id, revision: input.revision, responsibleMembershipId: input.membershipId, metadata: { from: card.agentId, to: input.membershipId, fromName: card.agent, toName: member.userProfile?.displayName || member.email },
    ...notice(context, input.membershipId, "You have a new deal", `${card.reference} for ${card.client}, ${formatPrice(card.price)}.`),
  }));
  return { id };
}

export async function addDealParty(context: Context, dealId: string, body: unknown) {
  const input = parse(dealPartySchema, body), { id } = await loadDealToChange(context, dealId), partyId = randomUUID();
  await asServer("AddDealParty", dc => sdk.addDealParty(dc, { ...actor(context), id, partyId, ...input, role: input.role as sdk.DealPartyRole, metadata: { role: input.role, name: input.name } }));
  return { id: partyId };
}
export async function removeDealParty(context: Context, dealId: string, value: string) {
  const { id } = await loadDealToChange(context, dealId), partyId = dealIdSchema.safeParse(value);
  if (!partyId.success) throw new WorkspaceError("NOT_FOUND", 404, "This person is no longer on the deal.");
  await asServer("RemoveDealParty", dc => sdk.removeDealParty(dc, { ...actor(context), id, partyId: partyId.data }));
  return { id };
}
export async function addDealNote(context: Context, dealId: string, body: unknown) {
  const input = parse(dealNoteSchema, body), { id } = await loadDealToChange(context, dealId);
  await asServer("AddDealNote", dc => sdk.addDealNote(dc, { ...actor(context), id, note: input.note }));
  return { id };
}
