import type { MobileInventoryItem, MobileInventoryMap } from "@estateos/shared/mobile";

/*
 * What the Inventory map shows, from GET /api/mobile/inventory/map. Pure, so tests cover it
 * without a web view.
 */

/** Where the map itself comes from (OpenFreeMap). */
export const MAP_HOST = "https://tiles.openfreemap.org";

export interface MapBounds { south: number; west: number; north: number; east: number }

/** One place on the map. Units of one project share its point, so a place often holds several. */
export interface MapSpot {
  key: string;
  latitude: number;
  longitude: number;
  approximate: boolean;
  radiusMeters: number | null;
  items: MobileInventoryItem[];
}

/** What the page inside the web view is given: only what it draws. */
export interface PagePin { key: string; lat: number; lng: number; approximate: boolean; radius: number | null; count: number; label: string; name: string }

export function mapSpots(pins: MobileInventoryMap["pins"]): MapSpot[] {
  const spots = new Map<string, MapSpot>();
  for (const { item, location } of pins) {
    const approximate = location.precision === "APPROXIMATE";
    const key = `${location.latitude},${location.longitude},${approximate ? "a" : "e"}`;
    const spot = spots.get(key);
    if (spot) { if (!spot.items.some(other => other.id === item.id)) spot.items.push(item); }
    else spots.set(key, { key, latitude: location.latitude, longitude: location.longitude, approximate, radiusMeters: location.radiusMeters, items: [item] });
  }
  return [...spots.values()];
}

/** "AED 2,035,000" → "2.04M", "AED 120,000" → "120K"; null without a price. */
export function shortPrice(price: string | null): string | null {
  const amount = Number(price?.replace(/[^\d.]/g, "") || NaN);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  // 999,500 rounds to a million, not to "1000K".
  if (amount >= 999_500) return `${Math.round(amount / 10_000) / 100}M`;
  return amount >= 1000 ? `${Math.round(amount / 1000)}K` : String(Math.round(amount));
}

const noun = (view: MobileInventoryMap["view"], count: number) => (view === "properties" ? (count === 1 ? "property" : "properties") : count === 1 ? "listing" : "listings");

export function pagePins(spots: readonly MapSpot[], view: MobileInventoryMap["view"]): PagePin[] {
  return spots.map(({ key, latitude, longitude, approximate, radiusMeters, items }) => {
    const [first] = items;
    const place = first?.place ?? first?.name ?? "";
    return {
      key, lat: latitude, lng: longitude, approximate, radius: radiusMeters, count: items.length,
      label: items.length > 1 ? String(items.length) : shortPrice(first?.price ?? null) ?? "1",
      name: items.length > 1 ? `${items.length} ${noun(view, items.length)}, ${place}` : [first?.price, first?.name, place].filter(Boolean).join(", "),
    };
  });
}

/** The line on the map: how many are shown, and why some are not. Nothing is left out silently. */
export function mapStatus(map: Pick<MobileInventoryMap, "view" | "total" | "mapped" | "hasMore"> & { shown: number }): string {
  const hidden = Math.max(0, map.total - map.mapped);
  const first = map.hasMore ? `Showing ${map.shown} of ${map.mapped}. Zoom in for more` : `${map.shown.toLocaleString("en-GB")} on the map`;
  return hidden ? `${first} · ${hidden} without a location` : first;
}

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export type PageMessage =
  | { type: "ready" } | { type: "clear" } | { type: "broken" } | { type: "tiles"; failed: boolean }
  | { type: "select"; key: string } | { type: "move"; bounds: MapBounds };

/** A message from the page, or null for anything else. */
export function pageMessage(data: string): PageMessage | null {
  let value: Record<string, unknown> | null;
  try { value = JSON.parse(data) as Record<string, unknown> | null; } catch { return null; }
  if (!value || typeof value !== "object") return null;
  if (value.type === "ready" || value.type === "clear" || value.type === "broken") return { type: value.type };
  if (value.type === "tiles") return { type: "tiles", failed: value.failed === true };
  if (value.type === "select" && typeof value.key === "string") return { type: "select", key: value.key };
  if (value.type === "move" && typeof value.bounds === "object" && value.bounds) {
    const { south, west, north, east } = value.bounds as Record<string, unknown>;
    if (finite(south) && finite(west) && finite(north) && finite(east)) {
      const lat = (n: number) => Math.max(-90, Math.min(90, n)), lng = (n: number) => Math.max(-180, Math.min(180, n));
      return { type: "move", bounds: { south: lat(south), west: lng(west), north: lat(north), east: lng(east) } };
    }
  }
  return null;
}

/** What the map's web view may open itself: only its own page. The map's credits open in the browser. */
export function mapNavigation(url: string, page: string): "load" | "open-outside" | "block" {
  if (url === "about:blank" || url.startsWith("data:") || url.replace(/\/+$/, "") === page.replace(/\/+$/, "")) return "load";
  return /^https:\/\/(openfreemap\.org|www\.openmaptiles\.org|www\.openstreetmap\.org)(\/|$)/.test(url) ? "open-outside" : "block";
}
