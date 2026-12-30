import "server-only";

import { randomUUID } from "node:crypto";
import { WorkspaceError } from "@/modules/organizations/server/errors";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";
import { DEFAULT_VAT_BPS, editRefusal, feeStatusRefusal, removeRefusal, shareStatusFor, shareStatusRefusal, splitFee, type FeeTerms } from "../commission";
import { dealReference, formatPrice } from "../model";
import type { Fee } from "../types";
import { agentCommissionSchema, commissionSettingsSchema, createFeeSchema, dealIdSchema, feeStatusSchema, removeFeeSchema, shareStatusSchema, updateFeeSchema } from "../validation";
import { feeView, loadDealFees } from "./commission-views";
import { asServer, isAdministrator, sdk, type Context } from "./data";
import { notice } from "./service";
import { actor, parse } from "./service-input";

/*
 * Changing commission: owners and administrators only, checked here and again in the database. Every amount is worked
 * out here from the deal's price; the browser sends percentages, never results. Each change is kept in the audit log
 * and not in the deal's history, because agents read that. Nothing here moves money.
 */

function administer(context: Context) {
  if (!isAdministrator(context)) throw new WorkspaceError("PERMISSION_DENIED", 403, "Only an owner or administrator can change commission.");
}
const refuse = (message: string | null) => { if (message) throw new WorkspaceError("CONFLICT", 409, message); };
const missing = () => new WorkspaceError("NOT_FOUND", 404, "This deal or fee was not found.");
const changed = () => new WorkspaceError("CONFLICT", 409, "Someone else changed this commission. Reload the page and try again.");
const recordId = (value: string) => { const id = dealIdSchema.safeParse(value); if (!id.success) throw missing(); return id.data; };
/** Today in Dubai, which is UTC+4 all year. */
const today = () => new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10);
function pastDay(value: string | null) {
  if (value && value > today()) throw new WorkspaceError("VALIDATION_ERROR", 400, "Choose today or an earlier date.");
  return value ?? today();
}

async function load(context: Context, dealValue: string) {
  administer(context);
  const dealId = recordId(dealValue), data = await loadDealFees(context, dealId);
  if (!data.deal) throw missing();
  return { dealId, data, price: Number(data.deal.priceMinor), dealRevision: data.deal.revision };
}
async function loadFee(context: Context, dealValue: string, feeValue: string, revision: number) {
  const loaded = await load(context, dealValue), id = recordId(feeValue), row = loaded.data.fees.find(item => canonicalUuid(item.id) === id);
  if (!row) throw missing();
  const fee = feeView(row);
  if (fee.revision !== revision) throw changed();
  return { ...loaded, id, fee, state: { status: fee.status, paidShares: fee.shares.filter(share => share.status === "PAID").length } };
}
const record = (dealId: string, change: string, fee: { id: string; payer: string }, more: Record<string, unknown> = {}) => ({ change, reference: dealReference(dealId), feeId: fee.id, payer: fee.payer, ...more });
const shareList = (shares: Fee["shares"]) => shares.map(share => ({ membershipId: share.membershipId, bps: share.bps, amount: share.amount }));

function amounts(price: number, terms: FeeTerms) {
  const split = splitFee(price, terms), slot = (index: number) => split.shares[index];
  return {
    split,
    row: {
      rateBps: terms.rateBps, baseMinor: String(price), amountMinor: String(split.fee), vatBps: terms.vatBps, vatMinor: String(split.vat), partnerBps: terms.partnerBps, partnerMinor: String(split.partner), agentsMinor: String(split.agents), agencyMinor: String(split.agency),
      memberIds: split.shares.map(share => share.membershipId),
      ...(slot(0) ? { share1: true, member1: slot(0).membershipId, bps1: slot(0).bps, amount1: String(slot(0).amount) } : {}), ...(slot(1) ? { share2: true, member2: slot(1).membershipId, bps2: slot(1).bps, amount2: String(slot(1).amount) } : {}),
      ...(slot(2) ? { share3: true, member3: slot(2).membershipId, bps3: slot(2).bps, amount3: String(slot(2).amount) } : {}), ...(slot(3) ? { share4: true, member4: slot(3).membershipId, bps4: slot(3).bps, amount4: String(slot(3).amount) } : {}),
    },
  };
}

export async function createFee(context: Context, dealValue: string, body: unknown) {
  administer(context);
  const input = parse(createFeeSchema, body), { dealId, data, price, dealRevision } = await load(context, dealValue), id = randomUUID();
  const { split, row } = amounts(price, { ...input.terms, vatBps: data.settings?.vatRegistered === false ? 0 : DEFAULT_VAT_BPS });
  await asServer("CreateDealFee", dc => sdk.createDealFee(dc, { ...actor(context), dealId, id, dealRevision, payer: input.payer as sdk.DealFeePayer, partnerName: input.partnerName, ...row, metadata: record(dealId, "CREATED", { id, payer: input.payer }, { amount: split.fee, shares: split.shares }) }));
  return { id };
}

export async function updateFee(context: Context, dealValue: string, feeValue: string, body: unknown) {
  administer(context);
  const input = parse(updateFeeSchema, body), { dealId, id, fee, state, price, dealRevision } = await loadFee(context, dealValue, feeValue, input.revision);
  refuse(editRefusal(state, input.reason));
  // The VAT a fee was made with stays: turning VAT off for the company is about new fees.
  const { split, row } = amounts(price, { ...input.terms, vatBps: fee.vatBps });
  await asServer("UpdateDealFee", dc => sdk.updateDealFee(dc, {
    ...actor(context), dealId, id, revision: input.revision, dealRevision, payer: input.payer as sdk.DealFeePayer, partnerName: input.partnerName, ...row, shareStatus: shareStatusFor(fee.status) as sdk.DealShareStatus,
    metadata: record(dealId, "UPDATED", { id, payer: input.payer }, { amountBefore: fee.amount, amount: split.fee, sharesBefore: shareList(fee.shares), shares: split.shares, ...(input.reason ? { reason: input.reason } : {}) }),
  }));
  return { id };
}

export async function removeFee(context: Context, dealValue: string, feeValue: string, body: unknown) {
  administer(context);
  const input = parse(removeFeeSchema, body), { dealId, id, fee, state } = await loadFee(context, dealValue, feeValue, input.revision);
  refuse(removeRefusal(state));
  await asServer("RemoveDealFee", dc => sdk.removeDealFee(dc, { ...actor(context), dealId, id, revision: input.revision, metadata: record(dealId, "REMOVED", fee, { amount: fee.amount, shares: shareList(fee.shares) }) }));
  return { id };
}

export async function setFeeStatus(context: Context, dealValue: string, feeValue: string, body: unknown) {
  administer(context);
  const input = parse(feeStatusSchema, body), { dealId, id, fee, state } = await loadFee(context, dealValue, feeValue, input.revision);
  refuse(feeStatusRefusal(state, input.status, input.reason));
  const date = pastDay(input.date), invoice = input.invoiceReference ?? fee.invoiceReference;
  const dates = input.status === "EXPECTED" ? { invoiceReference: null, invoicedOn: null, receivedOn: null }
    : input.status === "INVOICED" ? { invoiceReference: invoice, invoicedOn: fee.status === "RECEIVED" ? fee.invoicedOn ?? date : date, receivedOn: null } : { invoiceReference: invoice, invoicedOn: fee.invoicedOn, receivedOn: date };
  await asServer("SetDealFeeStatus", dc => sdk.setDealFeeStatus(dc, {
    ...actor(context), dealId, id, revision: input.revision, status: input.status as sdk.DealFeeStatus, ...dates, shareStatus: shareStatusFor(input.status) as sdk.DealShareStatus,
    metadata: record(dealId, "STATUS", fee, { from: fee.status, to: input.status, ...(input.reason ? { reason: input.reason } : {}) }),
  }));
  return { id };
}

export async function setShareStatus(context: Context, dealValue: string, feeValue: string, shareValue: string, body: unknown) {
  administer(context);
  const input = parse(shareStatusSchema, body), { dealId, id: feeId, fee } = await loadFee(context, dealValue, feeValue, input.revision);
  const id = recordId(shareValue), share = fee.shares.find(row => row.id === id);
  if (!share) throw missing();
  refuse(shareStatusRefusal(share, input.status, input.reason));
  const paid = input.status === "PAID";
  await asServer("SetDealShareStatus", dc => sdk.setDealShareStatus(dc, {
    ...actor(context), dealId, feeId, feeRevision: input.revision, id, from: share.status as sdk.DealShareStatus, to: input.status as sdk.DealShareStatus, paidOn: paid ? pastDay(input.date) : null,
    metadata: record(dealId, "SHARE", fee, { agent: share.name, amount: share.amount, from: share.status, to: input.status, ...(input.reason ? { reason: input.reason } : {}) }),
    ...(paid ? notice(context, share.membershipId, "Your commission is marked as paid", `${dealReference(dealId)}: ${formatPrice(share.amount)}.`) : {}),
  }));
  return { id };
}

export async function saveCommissionSettings(context: Context, body: unknown) {
  administer(context);
  const input = parse(commissionSettingsSchema, body);
  await asServer("SaveCommissionSettings", dc => sdk.saveCommissionSettings(dc, { ...actor(context), vatRegistered: input.vatRegistered }));
  return input;
}
export async function saveAgentCommission(context: Context, body: unknown) {
  administer(context);
  const input = parse(agentCommissionSchema, body);
  await asServer("SaveAgentCommission", dc => sdk.saveAgentCommission(dc, { ...actor(context), membershipId: input.membershipId, keep: input.percent !== null, shareBps: input.percent ?? 0 }));
  return { membershipId: input.membershipId };
}
