import { Stack } from "expo-router";

import { largeTitleOptions } from "@/navigation/options";
import { useColors } from "@/theme";

/**
 * The Today tab. Its eyebrow date and the "+" and avatar buttons beside the title cannot sit in a
 * native header, so Today hides the bar and LargeTitleScreen draws everything (header="none").
 */
export default function TodayTabLayout() {
  const colors = useColors();
  return <Stack screenOptions={{ ...largeTitleOptions(colors, "Today"), headerShown: false }} />;
}
