import "server-only";

import type { ListPropertiesAdvancedData, ListPropertyListingsData } from "@dataconnect/admin-generated";
import { getInventoryMembershipId, listEligibleInventoryAgents, listInventory, listInventoryMapPins } from "@/modules/inventory/server/service";
import { getInventoryWorkspace, getPropertyDetailData, type ListingMapPin, type PropertyMapPin } from "@/modules/inventory/server/views";
import { buildListingListOperationInput, buildPropertyListOperationInput } from "@/modules/inventory/validation";
import { validateInput } from "@/modules/organizations/server/validation";

import { mobileInventoryMapQuerySchema, mobileInventoryQuerySchema, toMobileInventoryList, toMobileInventoryMap, toMobilePropertyDetail } from "../inventory";
import { toInventoryOptions } from "../inventory-forms";

type Paged<T> = { total: number; hasNext: boolean } & T;
type PropertyPage = Paged<{ properties: ListPropertiesAdvancedData["properties"] }>;
type ListingPage = Paged<{ propertyListings: ListPropertyListingsData["propertyListings"] }>;

/**
 * GET /api/mobile/inventory: one page of properties or listings, through the web's own inventory
 * reads (same tenant scope and role rules; managers are refused there, as on the web). The other
 * segment is only counted, with a one-row read.
 */
export async function mobileInventoryList(input: unknown) {
  const query = validateInput(mobileInventoryQuerySchema, input);
  const { company } = await getInventoryWorkspace();
  const search = query.search || undefined;
  const page = (view: "properties" | "listings") => (query.view === view ? query.page : 1);
  const countOnly = (view: "properties" | "listings") => (query.view === view ? {} : { limit: 1, offset: 0 });

  const [properties, listings] = await Promise.all([
    listInventory("properties", {
      ...buildPropertyListOperationInput({ search, inventoryStatus: query.propertyStatus, page: page("properties") }),
      ...countOnly("properties"),
    }) as Promise<PropertyPage>,
    listInventory("listings", {
      ...buildListingListOperationInput({ search, listingStatus: query.listingStatus, page: page("listings") }),
      ...countOnly("listings"),
    }) as Promise<ListingPage>,
  ]);

  return toMobileInventoryList({
    companyId: company.id,
    view: query.view,
    page: query.page,
    properties: { rows: properties.properties, total: properties.total, hasNext: properties.hasNext },
    listings: { rows: listings.propertyListings, total: listings.total, hasNext: listings.hasNext },
  });
}

/**
 * GET /api/mobile/inventory/map: the pins of one segment through the web's own map read, which
 * applies the tenant scope, role rules, rate limit and each property's map display mode.
 */
export async function mobileInventoryMap(input: unknown, clientIp: string | null) {
  const { view, propertyStatus, listingStatus, search, ...bounds } = validateInput(mobileInventoryMapQuerySchema, input);
  const { company } = await getInventoryWorkspace();
  const status = view === "properties" ? { inventoryStatus: propertyStatus } : { listingStatus };
  const page = await listInventoryMapPins(view, { search: search || undefined, ...status, ...bounds }, clientIp);
  const shared = { companyId: company.id, total: page.total, mappedAll: page.mappedAll, hasMore: page.hasMore };
  return view === "properties"
    ? toMobileInventoryMap({ ...shared, view, pins: page.pins as PropertyMapPin[] })
    : toMobileInventoryMap({ ...shared, view, pins: page.pins as ListingMapPin[] });
}

/** GET /api/mobile/inventory/properties/[id]: the web's property detail read, trimmed for a phone. */
export async function mobilePropertyDetail(id: string) {
  return toMobilePropertyDetail(await getPropertyDetailData(id));
}

/**
 * GET /api/mobile/inventory/options: the member's own membership, and for owners and administrators
 * the active agents, read as the web's forms read them. Managers are refused, as on the web.
 */
export async function mobileInventoryOptions() {
  const { company, canManage } = await getInventoryWorkspace();
  const [membershipId, agents] = await Promise.all([getInventoryMembershipId(), canManage ? listEligibleInventoryAgents() : []]);
  return toInventoryOptions({ companyId: company.id, role: company.role, membershipId, agents });
}
