import { Stack } from "expo-router";

import { largeTitleOptions } from "@/navigation/options";
import { useColors } from "@/theme";

/** The Leads tab: a native stack for its large title. Detail screens push over the tabs instead (see (app)/_layout.tsx). */
export default function LeadsTabLayout() {
  const colors = useColors();
  return <Stack screenOptions={largeTitleOptions(colors, "Leads", colors.groupedBackground)} />;
}
