import { radius, spacing } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { StyleSheet, View } from "react-native";

import { ON_WHITE } from "./brand";
import { Gradient } from "./gradient";
import { Icon, type IconName } from "./icon";
import { PressScale } from "./motion";
import { Text } from "./text";
import { useTheme } from "./theme";

/**
 * A filter toggle in a horizontal row ("Mine", "Overdue", a stage). On a brand header band
 * (`tone="onBrand"`) it is glass with white text, and solid white once selected.
 */
export function FilterChip({ label, selected, onPress, icon, dot, disabled = false, tone = "default" }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
  /** A coloured dot before the label, e.g. the stage colour. */
  dot?: string;
  disabled?: boolean;
  tone?: "default" | "onBrand";
}) {
  const { colors, materials } = useTheme();
  const onBrand = tone === "onBrand";
  const foreground = onBrand ? (selected ? ON_WHITE.brand : "#ffffff") : selected ? materials.brandText : colors.foreground;
  const surface = onBrand
    ? selected ? styles.brandSelected : styles.brandIdle
    : selected ? { borderColor: "transparent" } : { backgroundColor: materials.glassStrong, borderColor: materials.glassBorder };
  return (
    <PressScale
      accessibilityRole="togglebutton"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      haptic={false}
      scaleTo={0.93}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={[styles.chip, surface, disabled ? styles.disabled : null]}
    >
      {selected && !onBrand ? <Gradient colors={materials.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[StyleSheet.absoluteFill, styles.round]} /> : null}
      {dot ? <View style={[styles.dot, { backgroundColor: selected && !onBrand ? materials.brandText : dot }]} /> : null}
      {icon ? <Icon name={icon} size={14} color={foreground} /> : null}
      <Text variant="footnote" weight={onBrand && selected ? "800" : "600"} style={{ color: foreground }} numberOfLines={1}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1] + 2,
    minHeight: 36,
    paddingHorizontal: spacing[3] + 2,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  brandIdle: { backgroundColor: "rgba(255,255,255,0.14)", borderColor: "rgba(255,255,255,0.3)" },
  brandSelected: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  round: { borderRadius: radius.full },
  dot: { width: 8, height: 8, borderRadius: 4 },
  disabled: { opacity: 0.45 },
});
