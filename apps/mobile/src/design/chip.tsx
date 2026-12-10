import { radius, spacing } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "./icon";
import { Text } from "./text";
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
  const { colors } = useTheme();
  const foreground = selected ? colors.primaryForeground : colors.foreground;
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
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : { backgroundColor: colors.card, borderColor: colors.border },
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: selected ? colors.primaryForeground : dot }]} /> : null}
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
    minHeight: 34,
    paddingHorizontal: spacing[3],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
});
