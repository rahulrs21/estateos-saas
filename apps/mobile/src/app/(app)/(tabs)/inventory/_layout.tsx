import { Stack } from "expo-router";

import { largeTitleOptions } from "@/navigation/options";
import { useColors } from "@/theme";

/** The Inventory tab: a native stack for its large title. Detail screens push over the tabs instead (see (app)/_layout.tsx). */
export default function InventoryTabLayout() {
  const colors = useColors();
  return <Stack screenOptions={largeTitleOptions(colors, "Inventory", colors.groupedBackground)} />;
}
