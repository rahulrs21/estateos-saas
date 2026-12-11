import { radius, spacing } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { Gradient } from "./gradient";
import { useTheme } from "./theme";

/** A filter toggle in a horizontal row ("Mine", "Overdue", a stage). */
export function FilterChip({ label, selected, onPress, icon, dot, disabled = false }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
  /** A coloured dot before the label, e.g. the stage colour. */
  dot?: string;
  disabled?: boolean;
}) {
  const { colors, materials } = useTheme();
  const foreground = selected ? materials.brandText : colors.foreground;
  return (
    <Pressable
      accessibilityRole="togglebutton"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { borderColor: "transparent" }
          : { backgroundColor: materials.glassStrong, borderColor: materials.glassBorder },
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      {selected ? <Gradient colors={materials.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[StyleSheet.absoluteFill, styles.round]} /> : null}
      {dot ? <View style={[styles.dot, { backgroundColor: selected ? materials.brandText : dot }]} /> : null}
      {icon ? <Icon name={icon} size={14} color={foreground} /> : null}
      <Text variant="footnote" weight="600" style={{ color: foreground }} numberOfLines={1}>{label}</Text>
    </Pressable>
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
  round: { borderRadius: radius.full },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
});
