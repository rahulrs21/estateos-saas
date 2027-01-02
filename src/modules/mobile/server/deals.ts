import "server-only";

import { propertyStatusLabel } from "@/modules/deals/model";
import { getDealPageData, getDealsPageData, getLeadDeals, getPropertyDeals } from "@/modules/deals/server/views";
import { requireActiveOrganizationRequest } from "@/modules/organizations/server/context";
import { canonicalUuid } from "@/modules/organizations/server/identifiers";

import { toMobileDealDetail, toMobileDealList, toMobileLeadDeals, toMobilePropertyDeals } from "../deals";

/* Deals for the phone, through the web's own readers: the same company, the same people, the same amounts hidden. */

const query = (input: unknown) => (typeof input === "object" && input !== null ? input : {}) as Record<string, string | undefined>;

/** GET /api/mobile/deals: one page of the list (status, type, due, q, page). */
export async function mobileDealList(input: unknown) {
  const { status, type, due, q, page } = query(input);
  return toMobileDealList(await getDealsPageData({ view: "list", status, type, due, q, page }));
}
/** GET /api/mobile/deals/[dealId]. */
export async function mobileDealDetail(input: unknown) {
  return toMobileDealDetail(await getDealPageData(query(input).dealId ?? ""), propertyStatusLabel);
}
/** GET /api/mobile/leads/[leadId]/deals. */
export async function mobileLeadDeals(input: unknown) {
  return toMobileLeadDeals(await getLeadDeals(query(input).leadId ?? ""));
}
/** GET /api/mobile/inventory/properties/[propertyId]/deals. */
export async function mobilePropertyDeals(input: unknown) {
  const [{ organizationId }, deals] = await Promise.all([requireActiveOrganizationRequest(), getPropertyDeals(query(input).propertyId ?? "")]);
  return toMobilePropertyDeals(canonicalUuid(organizationId), deals);
}
