import { StyleSheet, View } from "react-native";

import { useColors, useScheme } from "@/theme";
import { controlRim, radius } from "@/theme/tokens";

import { PressScale } from "./press-scale";
import { Text } from "./text";

/**
 * A pill in the rich look: filled in the tint when selected, white otherwise; an optional count.
 * As a filter it is a tab; as a choice in a form (`choice`) it is a radio button on the card's grey,
 * and `disabled` greys out what cannot be picked (a time already past).
 */
export function FilterPill({ label, count, selected, onPress, choice = false, disabled = false }: {
  label: string; count?: number; selected: boolean; onPress: () => void; choice?: boolean; disabled?: boolean;
}) {
  const colors = useColors();
  const shadow = useScheme() === "dark" || selected || choice ? null : styles.shadow;
  // In Liquid Glass the pill is a drop of glass, clear or in the tint; choices on a card stay flat.
  const edge = !choice && colors.glassEdge ? (selected ? controlRim : colors.glassEdge) : shadow;
  const idle = choice ? colors.inset : colors.surface;
  return (
    <PressScale
      accessibilityRole={choice ? "radio" : "tab"}
      accessibilityState={choice ? { checked: selected, disabled } : { selected, disabled }}
      accessibilityLabel={count == null ? label : `${label}, ${count}`}
      disabled={disabled}
      onPress={onPress}
      swellTo={1.05}
      style={[styles.pill, { backgroundColor: selected ? colors.tint : idle }, edge, disabled ? styles.disabled : null]}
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
  disabled: { opacity: 0.4 },
});
