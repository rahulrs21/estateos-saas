import { Stack } from "expo-router";

import { largeTitleOptions } from "@/navigation/options";
import { useColors } from "@/theme";

/** The Inventory tab: a native stack. Detail screens push over the tabs instead (see (app)/_layout.tsx). */
export default function InventoryTabLayout() {
  const colors = useColors();
  // The rich look draws its own green header (HeroHeader), so the native bar is hidden.
  return <Stack screenOptions={{ ...largeTitleOptions(colors, "Inventory", colors.groupedBackground), headerShown: false }} />;
}
