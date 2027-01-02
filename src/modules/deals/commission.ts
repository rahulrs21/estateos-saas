import { parsePrice } from "./model";

/*
 * Commission rules (docs/DEALS_PLAN.md#commission). Pure, and the only place an amount is worked out: the form shows a
 * preview with it, and the server works everything out again from the deal's own price. Amounts are whole fils and
 * percentages are basis points (1% = 100), so there are never decimals to lose.
 */

export const FEE_PAYERS = ["BUYER", "SELLER", "LANDLORD", "TENANT", "DEVELOPER"] as const;
export type FeePayer = (typeof FEE_PAYERS)[number];
export const FEE_PAYER_LABELS: Record<FeePayer, string> = { BUYER: "Buyer", SELLER: "Seller", LANDLORD: "Landlord", TENANT: "Tenant", DEVELOPER: "Developer" };

export const FEE_STATUSES = ["EXPECTED", "INVOICED", "RECEIVED"] as const;
export type FeeStatus = (typeof FEE_STATUSES)[number];
export const FEE_STATUS_LABELS: Record<FeeStatus, string> = { EXPECTED: "Expected", INVOICED: "Invoiced", RECEIVED: "Received" };

export const SHARE_STATUSES = ["NOT_DUE", "DUE", "PAID"] as const;
export type ShareStatus = (typeof SHARE_STATUSES)[number];
export const SHARE_STATUS_LABELS: Record<ShareStatus, string> = { NOT_DUE: "Not due", DUE: "Due", PAID: "Paid" };

export const FULL = 10_000;
export const DEFAULT_VAT_BPS = 500;
/** One database change writes at most this many shares, and a deal holds at most this many fees. */
export const MAX_SHARES = 4;
export const MAX_FEES = 6;

/** "2", "2.5" or "12.75%" as basis points; null when it is not a percentage from 0 to 100. */
export function parsePercent(value: unknown): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?\s*%?$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const bps = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return bps <= FULL ? bps : null;
}
/** 250 → "2.5"; what a percentage field shows. */
export const percentInput = (bps: number) => String(bps / 100);
export const formatPercent = (bps: number) => `${percentInput(bps)}%`;

/** A percentage of an amount in fils. BigInt, because the largest price times 10,000 is more than a number holds exactly. */
function portion(minor: number, bps: number, rounding: "NEAREST" | "DOWN") {
  const full = BigInt(FULL), raw = BigInt(minor) * BigInt(bps);
  return Number((rounding === "NEAREST" ? raw + full / BigInt(2) : raw) / full);
}

export type FeeTerms = {
  /** A percentage of the price, or a fixed amount: exactly one of the two. */
  rateBps: number | null; fixedMinor: number | null;
  vatBps: number; partnerBps: number;
  shares: readonly { membershipId: string; bps: number }[];
};
export type FeeAmounts = { fee: number; vat: number; partner: number; afterPartner: number; shares: { membershipId: string; bps: number; amount: number }[]; agents: number; agency: number };

export const feeProblem = (terms: FeeTerms): string | null => {
  if ((terms.rateBps === null) === (terms.fixedMinor === null)) return "Enter the fee as a percentage or as an amount.";
  if (terms.shares.length > MAX_SHARES) return `A fee can be shared between at most ${MAX_SHARES} agents.`;
  if (new Set(terms.shares.map(share => share.membershipId)).size !== terms.shares.length) return "Each agent can have one share of a fee.";
  if (terms.shares.reduce((sum, share) => sum + share.bps, 0) > FULL) return "The agents' shares add up to more than 100%.";
  return null;
};

/**
 * Who gets what: the partner broker's percentage comes off the fee first, each agent gets a percentage of what is left,
 * and the agency keeps the rest. Agents' amounts are rounded down, so any odd fils stay with the agency and the parts
 * always add up to the fee. VAT is on top and is never shared.
 */
export function splitFee(priceMinor: number, terms: FeeTerms): FeeAmounts {
  const problem = feeProblem(terms);
  if (problem) throw new RangeError(problem);
  const fee = terms.fixedMinor ?? portion(priceMinor, terms.rateBps ?? 0, "NEAREST");
  const partner = portion(fee, terms.partnerBps, "NEAREST"), afterPartner = fee - partner;
  const shares = terms.shares.map(share => ({ membershipId: share.membershipId, bps: share.bps, amount: portion(afterPartner, share.bps, "DOWN") }));
  const agents = shares.reduce((sum, share) => sum + share.amount, 0);
  return { fee, vat: portion(fee, terms.vatBps, "NEAREST"), partner, afterPartner, shares, agents, agency: afterPartner - agents };
}

/** An amount above zero in fils, or null. */
export const parseFeeAmount = (value: unknown) => parsePrice(String(value ?? "")) || null;

// --- What may change ------------------------------------------------------------------------------------------------

type FeeState = { status: FeeStatus; paidShares: number };
const PAID_FIRST = "An agent's share of this fee is marked as paid. Change that share back to due first.";
const REASON = "This fee was received, so say why you are changing it.";

/** Why the amounts of a fee cannot change now, or null. */
export const editRefusal = (fee: FeeState, reason: string | null) => fee.paidShares > 0 ? PAID_FIRST : fee.status === "RECEIVED" && !reason ? REASON : null;
export const removeRefusal = (fee: FeeState) => fee.status === "EXPECTED" ? null : "Only an expected fee can be removed. Set it back to expected first.";
/** Fees usually go forward; taking back "received" needs a reason, and no agent paid from it. */
export function feeStatusRefusal(fee: FeeState, to: FeeStatus, reason: string | null) {
  if (fee.status === to) return `This fee is already ${FEE_STATUS_LABELS[to].toLowerCase()}.`;
  return fee.status === "RECEIVED" ? editRefusal(fee, reason) : null;
}
/** What a fee's unpaid shares are worth to the agent at this moment: due once the fee has been received. */
export const shareStatusFor = (fee: FeeStatus): ShareStatus => fee === "RECEIVED" ? "DUE" : "NOT_DUE";
export function shareStatusRefusal(share: { status: ShareStatus }, to: "DUE" | "PAID", reason: string | null) {
  if (share.status === "NOT_DUE") return "This share is not due yet. Mark the fee as received first.";
  if (share.status === to) return `This share is already ${SHARE_STATUS_LABELS[to].toLowerCase()}.`;
  return to === "DUE" && !reason ? "Say why this share is no longer paid." : null;
}
/** A percentage fee keeps the amount it was worked out with, so a new price never changes it silently. */
export const priceMoved = (fee: { rateBps: number | null; base: number; status: FeeStatus }, priceMinor: number) => fee.rateBps !== null && fee.status !== "RECEIVED" && fee.base !== priceMinor;
