import { leadInitials } from "@estateos/shared/leads";
import { StyleSheet, View } from "react-native";

import { Gradient } from "./gradient";
import { Text } from "./text";
import { useTheme } from "./theme";

/** The same name always gets the same colour. */
export function avatarIndex(name: string, count: number) {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % count;
}

/** Initials on a colourful gradient, using the same initials rule as the web. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { avatarGradients } = useTheme();
  const colors = avatarGradients[avatarIndex(name, avatarGradients.length)]!;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Gradient colors={colors} style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
        <Text
          weight="700"
          maxFontSizeMultiplier={1.2}
          style={[styles.initials, { fontSize: Math.round(size * 0.38), lineHeight: Math.round(size * 0.46) }]}
        >
          {leadInitials(name) || "?"}
        </Text>
      </Gradient>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  initials: { color: "#ffffff", letterSpacing: 0.3 },
});
