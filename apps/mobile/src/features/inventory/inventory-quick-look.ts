import type { MobileInventoryItem } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { Share } from "react-native";

import type { QuickAction } from "@/components/ui/quick-look";

import { itemShareMessage } from "./inventory-model";

/** Quick Look on a property or listing (a long press): open it, book a viewing, or share it. */
export function inventoryQuickActions(item: MobileInventoryItem, open: (propertyId: string) => void): QuickAction[] {
  return [
    { label: "Open Property", symbol: "arrowRight", onPress: () => open(item.propertyId) },
    { label: "Book Viewing", symbol: "calendar", onPress: () => router.push({ pathname: "/book-viewing", params: { propertyId: item.propertyId, title: item.name } }) },
    { label: "Share", symbol: "share", onPress: () => { void Share.share({ message: itemShareMessage(item) }); } },
  ];
}
