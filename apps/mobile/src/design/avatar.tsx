import { leadInitials } from "@estateos/shared/leads";
import { radius } from "@estateos/shared/tokens";
import { StyleSheet, View } from "react-native";

import { Text } from "./text";
import { useTheme } from "./theme";

/** Initials in a tinted circle, using the same initials rule as the web. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { tiles } = useTheme();
  return (
    <View style={[styles.circle, { width: size, height: size, backgroundColor: tiles.teal.bg }]} accessibilityElementsHidden importantForAccessibility="no">
      <Text variant={size >= 56 ? "title3" : "headline"} style={{ color: tiles.teal.fg }} maxFontSizeMultiplier={1.2}>{leadInitials(name) || "?"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
