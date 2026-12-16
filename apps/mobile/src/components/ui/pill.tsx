import { StyleSheet, View } from "react-native";

import { useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

import { PressScale } from "./press-scale";
import { Text } from "./text";

/** A filter pill in the rich look: filled in the tint when selected, white otherwise; an optional count. */
export function FilterPill({ label, count, selected, onPress }: { label: string; count?: number; selected: boolean; onPress: () => void }) {
  const colors = useColors();
  const shadow = useScheme() === "dark" || selected ? null : styles.shadow;
  return (
    <PressScale
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={count == null ? label : `${label}, ${count}`}
      onPress={onPress}
      style={[styles.pill, { backgroundColor: selected ? colors.tint : colors.surface }, shadow]}
    >
      <Text variant="subhead" weight="600" style={{ color: selected ? colors.onTint : colors.label }}>{label}</Text>
      {count == null ? null : (
        <View style={[styles.count, { backgroundColor: selected ? "rgba(255,255,255,0.22)" : colors.circleFill }]}>
          <Text variant="caption" weight="700" style={{ color: selected ? colors.onTint : colors.tint }}>{count.toLocaleString("en-GB")}</Text>
        </View>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill },
  count: { minWidth: 24, height: 22, borderRadius: 11, paddingHorizontal: 7, alignItems: "center", justifyContent: "center" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
});
