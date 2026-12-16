import { Stack } from "expo-router";

import { largeTitleOptions } from "@/navigation/options";
import { useColors } from "@/theme";

/** The Leads tab: a native stack for its large title. Detail screens push over the tabs instead (see (app)/_layout.tsx). */
export default function LeadsTabLayout() {
  const colors = useColors();
  // The rich look draws its own green header (HeroHeader), so the native bar is hidden.
  return <Stack screenOptions={{ ...largeTitleOptions(colors, "Leads", colors.groupedBackground), headerShown: false }} />;
}
