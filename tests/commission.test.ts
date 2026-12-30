import assert from "node:assert/strict";
import test from "node:test";
import { editRefusal, feeProblem, feeStatusRefusal, formatPercent, parseFeeAmount, parsePercent, priceMoved, removeRefusal, shareStatusFor, shareStatusRefusal, splitFee, type FeeTerms } from "../src/modules/deals/commission";
import { MAX_PRICE_MINOR } from "../src/modules/deals/model";

const aed = (value: number) => Math.round(value * 100);
const terms = (changes: Partial<FeeTerms> = {}): FeeTerms => ({ rateBps: 200, fixedMinor: null, vatBps: 500, partnerBps: 0, shares: [], ...changes });

test("the plan's example: 2% of AED 2,000,000, a partner with 25% and an agent with 50%", () => {
  const split = splitFee(aed(2_000_000), terms({ partnerBps: 2_500, shares: [{ membershipId: "a", bps: 5_000 }] }));
  assert.deepEqual(split, { fee: aed(40_000), vat: aed(2_000), partner: aed(10_000), afterPartner: aed(30_000), shares: [{ membershipId: "a", bps: 5_000, amount: aed(15_000) }], agents: aed(15_000), agency: aed(15_000) });
});

test("without shares the agency keeps the fee, and a fixed fee ignores the price", () => {
  assert.equal(splitFee(aed(96_000), terms({ rateBps: 500 })).agency, aed(4_800));
  const fixed = splitFee(aed(96_000), terms({ rateBps: null, fixedMinor: aed(5_000), vatBps: 0 }));
  assert.equal(fixed.fee, aed(5_000)); assert.equal(fixed.vat, 0);
});

test("odd fils stay with the agency, and the parts always add up to the fee", () => {
  const split = splitFee(0, terms({ rateBps: null, fixedMinor: 101, shares: [{ membershipId: "a", bps: 5_000 }, { membershipId: "b", bps: 5_000 }] }));
  assert.deepEqual(split.shares.map(share => share.amount), [50, 50]); assert.equal(split.agency, 1);
  for (let price = 1; price < 5_000_000; price += 61_357) for (const partnerBps of [0, 1, 3_333, 10_000]) {
    const row = splitFee(price, terms({ rateBps: 233, partnerBps, shares: [{ membershipId: "a", bps: 3_333 }, { membershipId: "b", bps: 1_667 }, { membershipId: "c", bps: 5_000 }] }));
    assert.equal(row.partner + row.agents + row.agency, row.fee); assert.ok(row.agency >= 0);
    assert.equal(row.agents, row.shares.reduce((sum, share) => sum + share.amount, 0));
  }
});

test("0% and 100% shares, and the largest price, are exact", () => {
  const all = splitFee(MAX_PRICE_MINOR, terms({ rateBps: 9_999, shares: [{ membershipId: "a", bps: 10_000 }, { membershipId: "b", bps: 0 }] }));
  assert.equal(all.fee, 999_900_000_000); assert.equal(all.shares[0].amount, all.fee); assert.equal(all.shares[1].amount, 0); assert.equal(all.agency, 0);
});

test("impossible splits are refused", () => {
  assert.match(feeProblem(terms({ shares: [{ membershipId: "a", bps: 6_000 }, { membershipId: "b", bps: 4_001 }] })) ?? "", /more than 100%/);
  assert.match(feeProblem(terms({ shares: [{ membershipId: "a", bps: 1 }, { membershipId: "a", bps: 1 }] })) ?? "", /one share/);
  assert.match(feeProblem(terms({ shares: ["a", "b", "c", "d", "e"].map(membershipId => ({ membershipId, bps: 1 })) })) ?? "", /at most 4/);
  assert.ok(feeProblem(terms({ rateBps: null }))); assert.ok(feeProblem(terms({ fixedMinor: 1 })));
  assert.throws(() => splitFee(100, terms({ rateBps: null })), RangeError);
});

test("percentages and amounts are read strictly", () => {
  assert.deepEqual(["2", "2.5", "12.75%", "100", "0", " 5 % "].map(parsePercent), [200, 250, 1_275, 10_000, 0, 500]);
  for (const bad of ["", "-1", "100.01", "101", "2,5", "2.555", "abc", "1e2", null]) assert.equal(parsePercent(bad), null);
  assert.equal(formatPercent(250), "2.5%"); assert.equal(parseFeeAmount("5,000"), aed(5_000)); assert.equal(parseFeeAmount("0"), null); assert.equal(parseFeeAmount("x"), null);
});

test("a received fee changes only with a reason, and never under a paid share", () => {
  assert.equal(editRefusal({ status: "INVOICED", paidShares: 0 }, null), null);
  assert.match(editRefusal({ status: "RECEIVED", paidShares: 0 }, null) ?? "", /say why/); assert.equal(editRefusal({ status: "RECEIVED", paidShares: 0 }, "Typo"), null);
  assert.match(editRefusal({ status: "RECEIVED", paidShares: 1 }, "Typo") ?? "", /marked as paid/);
  assert.equal(removeRefusal({ status: "EXPECTED", paidShares: 0 }), null); assert.ok(removeRefusal({ status: "INVOICED", paidShares: 0 })); assert.ok(removeRefusal({ status: "RECEIVED", paidShares: 0 }));
});

test("a share follows its fee: due when received, and paid only then", () => {
  assert.deepEqual((["EXPECTED", "INVOICED", "RECEIVED"] as const).map(shareStatusFor), ["NOT_DUE", "NOT_DUE", "DUE"]);
  assert.equal(feeStatusRefusal({ status: "EXPECTED", paidShares: 0 }, "RECEIVED", null), null); assert.ok(feeStatusRefusal({ status: "INVOICED", paidShares: 0 }, "INVOICED", null));
  assert.ok(feeStatusRefusal({ status: "RECEIVED", paidShares: 0 }, "INVOICED", null)); assert.equal(feeStatusRefusal({ status: "RECEIVED", paidShares: 0 }, "INVOICED", "Cheque bounced"), null);
  assert.ok(feeStatusRefusal({ status: "RECEIVED", paidShares: 2 }, "INVOICED", "Cheque bounced"));
  assert.match(shareStatusRefusal({ status: "NOT_DUE" }, "PAID", null) ?? "", /not due yet/); assert.equal(shareStatusRefusal({ status: "DUE" }, "PAID", null), null);
  assert.ok(shareStatusRefusal({ status: "PAID" }, "DUE", null)); assert.equal(shareStatusRefusal({ status: "PAID" }, "DUE", "Wrong agent"), null);
});

test("a new price is pointed out, not applied", () => {
  assert.equal(priceMoved({ rateBps: 200, base: 100, status: "EXPECTED" }, 200), true); assert.equal(priceMoved({ rateBps: 200, base: 100, status: "EXPECTED" }, 100), false);
  assert.equal(priceMoved({ rateBps: null, base: 100, status: "EXPECTED" }, 200), false); assert.equal(priceMoved({ rateBps: 200, base: 100, status: "RECEIVED" }, 200), false);
});
