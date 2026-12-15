import "server-only";

import type { ListPropertiesAdvancedData, ListPropertyListingsData } from "@dataconnect/admin-generated";
import { listInventory } from "@/modules/inventory/server/service";
import { getInventoryWorkspace, getPropertyDetailData } from "@/modules/inventory/server/views";
import { buildListingListOperationInput, buildPropertyListOperationInput } from "@/modules/inventory/validation";
import { validateInput } from "@/modules/organizations/server/validation";

import { mobileInventoryQuerySchema, toMobileInventoryList, toMobilePropertyDetail } from "../inventory";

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

/** GET /api/mobile/inventory/properties/[id]: the web's property detail read, trimmed for a phone. */
export async function mobilePropertyDetail(id: string) {
  return toMobilePropertyDetail(await getPropertyDetailData(id));
}
