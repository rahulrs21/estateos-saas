import { Pressable, StyleSheet } from "react-native";

import { useColors } from "@/theme";
import { PRESSED_OPACITY } from "@/theme/tokens";

import { Text } from "./text";

/** The grey pill of an iOS compact date or time picker ("16 Dec 2026", "10:00 AM"). */
export function PickerPill({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel: string }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={({ pressed }) => [styles.pill, { backgroundColor: colors.fill }, pressed ? styles.pressed : null]}
    >
      <Text variant="body">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: 7, paddingVertical: 5, paddingHorizontal: 10 },
  pressed: { opacity: PRESSED_OPACITY },
});
