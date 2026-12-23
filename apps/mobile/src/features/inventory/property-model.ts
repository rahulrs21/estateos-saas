import type { MobilePropertyDetail } from "@estateos/shared/mobile";

import type { ColorToken } from "@/theme/tokens";

/*
 * What Property detail shows (10 Property detail in DESIGN_SPEC.md), from
 * GET /api/mobile/inventory/properties/[id]. Pure, so tests cover it.
 */

type Property = MobilePropertyDetail["property"];

const STATUS: Record<Property["status"], { label: string; color: ColorToken }> = {
  AVAILABLE: { label: "Available", color: "successText" },
  RESERVED: { label: "Reserved", color: "warningText" },
  SOLD: { label: "Sold", color: "secondaryLabel" },
  RENTED: { label: "Rented", color: "secondaryLabel" },
  DRAFT: { label: "Draft", color: "secondaryLabel" },
  INACTIVE: { label: "Inactive", color: "secondaryLabel" },
};

/** "AVAILABLE · FOR SALE · OFF PLAN", in the status's colour. */
export function statusLine(property: Property) {
  const status = STATUS[property.status];
  const purpose = property.purpose === "SALE" ? "For sale" : property.purpose === "RENT" ? "For rent" : null;
  const market = property.marketType === "OFF_PLAN" ? "Off plan" : "Ready";
  return { text: [status.label, purpose, market].filter(Boolean).join(" · ").toUpperCase(), color: status.color };
}

/** "Yas Island, Abu Dhabi · Unit C1-33". */
export function placeLine(property: Property) {
  return [property.place, property.unitNumber ? `Unit ${property.unitNumber}` : null].filter(Boolean).join(" · ");
}

/** The App Store-style strip: BEDS 3 | BATHS 4 | SQ FT 2,350 | AED/SQ FT 1,196. */
export function infoStrip(property: Property) {
  const unit = property.areaUnit === "SQM" ? "SQ M" : "SQ FT";
  const number = (value: number | null) => (value == null ? "–" : value.toLocaleString("en-US"));
  return [
    { label: "BEDS", value: property.bedrooms === 0 ? "Studio" : number(property.bedrooms) },
    { label: "BATHS", value: number(property.bathrooms) },
    { label: unit, value: number(property.area) },
    { label: `${property.currency}/${unit}`, value: property.pricePerArea ?? "–" },
  ];
}

/** DETAILS rows; a missing value reads "None". */
export function detailRows(property: Property) {
  return [
    { label: "Reference", value: property.reference },
    { label: "Project", value: property.project?.name ?? property.building ?? "None" },
    { label: "Developer", value: property.developer?.name ?? "None" },
    { label: "Agent", value: property.agent ?? "Unassigned" },
  ];
}

/** What Share sends: what someone needs to recognise the property. No link: the inventory is private. */
export function shareMessage(property: Property) {
  return [property.title, property.price, placeLine(property), `Ref ${property.reference}`].filter(Boolean).join("\n");
}

/** A maps link for the location the server allows (an exact point, or the centre of an area). */
export function mapsUrl(location: NonNullable<MobilePropertyDetail["location"]>, label: string, platform: "ios" | "android" | string) {
  const point = `${location.latitude},${location.longitude}`;
  return platform === "ios"
    ? `https://maps.apple.com/?ll=${point}&q=${encodeURIComponent(label)}`
    : `https://www.google.com/maps/search/?api=1&query=${point}`;
}

/** Reasons that hold for every match, so they say nothing about this lead. */
const EVERY_MATCH = /^(Available inventory|Active (sale|rental) listing|Price quoted|Monthly rent)/;

/** Why a lead matches, in one line: "Location matches Yas Island · 3 bedrooms match 3". */
export function matchReasons(reasons: readonly string[]): string {
  return reasons.filter(reason => !EVERY_MATCH.test(reason)).join(" · ") || "No requirements recorded yet";
}
