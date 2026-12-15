import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { useColors } from "@/theme";
import { PRESSED_OPACITY, size, type } from "@/theme/tokens";

import { Text } from "./text";

type InputProps = Omit<ComponentProps<typeof TextInput>, "style" | "placeholderTextColor">;

/** A form row that is all text field (New Lead's "First name"), 44 tall; `leading` sits before it ("+971 ⌄"). */
export function TextFieldRow({ leading, invalid = false, ...props }: InputProps & { leading?: ReactNode; invalid?: boolean }) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      {leading}
      <TextInput
        {...props}
        placeholderTextColor={invalid ? colors.destructive : colors.placeholder}
        style={[type.body, styles.input, { color: colors.label }]}
      />
    </View>
  );
}

/** A labelled row whose value is typed on the right ("Area   Yas Island"). */
export function InlineFieldRow({ label, ...props }: InputProps & { label: string }) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Text variant="body">{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={props.accessibilityLabel ?? label}
        placeholderTextColor={colors.placeholder}
        style={[type.body, styles.input, styles.right, { color: colors.secondaryLabel }]}
      />
    </View>
  );
}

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
  row: { minHeight: size.rowMin, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  input: { flex: 1, minWidth: 0, paddingVertical: 11, lineHeight: undefined },
  right: { textAlign: "right" },
  pill: { borderRadius: 7, paddingVertical: 5, paddingHorizontal: 10 },
  pressed: { opacity: PRESSED_OPACITY },
});
