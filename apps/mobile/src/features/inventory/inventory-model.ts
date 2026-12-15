import type { MobileInventoryItem, MobileInventoryList } from "@estateos/shared/mobile";

import type { InventoryFilters } from "@/api/inventory";
import type { ColorToken } from "@/theme/tokens";

/*
 * What the Inventory list shows (09 Inventory in DESIGN_SPEC.md), from GET /api/mobile/inventory.
 * Pure, so tests cover it without rendering.
 */

/** The status menu ("Available ⌄"): each choice filters both segments. */
export const STATUS_CHOICES = [
  { key: "available", label: "Available", propertyStatus: "AVAILABLE", listingStatus: "ACTIVE" },
  { key: "reserved", label: "Reserved", propertyStatus: "RESERVED", listingStatus: "UNDER_OFFER" },
  { key: "sold", label: "Sold", propertyStatus: "SOLD", listingStatus: "SOLD" },
  { key: "rented", label: "Rented", propertyStatus: "RENTED", listingStatus: "RENTED" },
  { key: "all", label: "All", propertyStatus: null, listingStatus: null },
] as const satisfies readonly { key: string; label: string; propertyStatus: InventoryFilters["propertyStatus"]; listingStatus: InventoryFilters["listingStatus"] }[];

export type StatusChoice = (typeof STATUS_CHOICES)[number]["key"];

export function inventoryFilters(view: InventoryFilters["view"], status: StatusChoice, search: string): InventoryFilters {
  const choice = STATUS_CHOICES.find(option => option.key === status) ?? STATUS_CHOICES[0];
  return { view, search, propertyStatus: choice.propertyStatus, listingStatus: choice.listingStatus };
}

/** "Properties 30", "Listings 22"; just the names until the counts arrive. */
export function segmentLabels(counts: MobileInventoryList["counts"] | undefined) {
  return counts
    ? [`Properties ${counts.properties.toLocaleString("en-GB")}`, `Listings ${counts.listings.toLocaleString("en-GB")}`]
    : ["Properties", "Listings"];
}

const STATUS_LABELS: Record<string, { label: string; color: ColorToken }> = {
  AVAILABLE: { label: "Available", color: "successText" },
  ACTIVE: { label: "Active", color: "successText" },
  APPROVED: { label: "Approved", color: "successText" },
  RESERVED: { label: "Reserved", color: "warningText" },
  UNDER_OFFER: { label: "Under offer", color: "warningText" },
  PENDING_REVIEW: { label: "Pending review", color: "warningText" },
  PAUSED: { label: "Paused", color: "secondaryLabel" },
  SOLD: { label: "Sold", color: "secondaryLabel" },
  RENTED: { label: "Rented", color: "secondaryLabel" },
  DRAFT: { label: "Draft", color: "secondaryLabel" },
  INACTIVE: { label: "Inactive", color: "secondaryLabel" },
  CLOSED: { label: "Closed", color: "secondaryLabel" },
  ARCHIVED: { label: "Archived", color: "secondaryLabel" },
  WITHDRAWN: { label: "Withdrawn", color: "secondaryLabel" },
  EXPIRED: { label: "Expired", color: "secondaryLabel" },
};

/** "Available" in green, "Reserved" in orange, the rest grey. */
export function statusOf(item: Pick<MobileInventoryItem, "status">) {
  return STATUS_LABELS[item.status] ?? { label: item.status.charAt(0) + item.status.slice(1).toLowerCase().replaceAll("_", " "), color: "secondaryLabel" as ColorToken };
}

const MARKET = { OFF_PLAN: "Off plan", SECONDARY: "Ready" } as const;

/** "AED 2,810,000", "AED 120,000 / year"; "Price on request" without one. */
export function priceOf(item: Pick<MobileInventoryItem, "price" | "rentalPeriod">) {
  if (!item.price) return "Price on request";
  return item.rentalPeriod ? `${item.price} / ${item.rentalPeriod === "MONTHLY" ? "month" : "year"}` : item.price;
}

const beds = (item: MobileInventoryItem) => (item.bedrooms == null ? null : item.bedrooms === 0 ? "Studio" : `${item.bedrooms} bd`);
const area = (item: MobileInventoryItem) => (item.area == null ? null : `${item.area.toLocaleString("en-US")} ${item.areaUnit === "SQM" ? "sq m" : "sq ft"}`);

/** The hero card: "OFF PLAN · YAS ISLAND", the price, "Marisol Yas Gardens · 3 bd · 4 ba · 2,350 sq ft". */
export function heroLines(item: MobileInventoryItem) {
  return {
    eyebrow: [MARKET[item.marketType], item.place].filter(Boolean).join(" · ").toUpperCase(),
    price: priceOf(item),
    detail: [item.name, beds(item), item.bathrooms == null ? null : `${item.bathrooms} ba`, area(item)].filter(Boolean).join(" · "),
  };
}

/** A list row: the price, then "Qasr Marjan Shores · 2 bd". */
export function rowLines(item: MobileInventoryItem) {
  return { price: priceOf(item), detail: [item.name, beds(item)].filter(Boolean).join(" · ") };
}

export type InventoryListItem =
  | { type: "hero"; key: string; item: MobileInventoryItem }
  | { type: "row"; key: string; item: MobileInventoryItem; first: boolean; last: boolean };

/** The first result as the hero card; the rest as one inset group. */
export function inventoryListItems(items: readonly MobileInventoryItem[]): InventoryListItem[] {
  const [hero, ...rest] = items;
  if (!hero) return [];
  return [
    { type: "hero", key: `hero:${hero.kind}:${hero.id}`, item: hero },
    ...rest.map((item, index) => ({ type: "row" as const, key: `${item.kind}:${item.id}`, item, first: index === 0, last: index === rest.length - 1 })),
  ];
}
