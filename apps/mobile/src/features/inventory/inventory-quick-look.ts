import type { MobileInventoryItem } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { Share } from "react-native";

import type { QuickAction } from "@/components/ui/quick-look";

import { askAbout } from "@/features/copilot/ask-subject";

import { itemShareMessage } from "./inventory-model";

/** Quick Look on a property or listing (a long press): open it, book a viewing, share it, or ask about it. */
export function inventoryQuickActions(item: MobileInventoryItem, open: (propertyId: string) => void): QuickAction[] {
  return [
    { label: "Open Property", symbol: "arrowRight", onPress: () => open(item.propertyId) },
    { label: "Book Viewing", symbol: "calendar", onPress: () => router.push({ pathname: "/book-viewing", params: { propertyId: item.propertyId, title: item.name } }) },
    { label: "Share", symbol: "share", onPress: () => { void Share.share({ message: itemShareMessage(item) }); } },
    // The AI finds a property by its own reference; a listing row carries the listing's.
    ...(item.kind === "property" ? [{ label: "Ask AI", symbol: "sparkles" as const, onPress: () => askAbout("property", item.reference) }] : []),
  ];
}
