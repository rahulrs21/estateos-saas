import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from "react-native";

import { Text } from "./text";
import { useTheme, type Theme } from "./theme";

export type ButtonVariant = "primary" | "secondary" | "plain" | "destructive";

export interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
  title: string;
  variant?: ButtonVariant;
  loading?: boolean;
  /** Stretch to the container's width (default) or size to the label. */
  block?: boolean;
}

function palette(variant: ButtonVariant, { colors }: Theme) {
  switch (variant) {
    case "secondary": return { background: colors.secondary, text: colors.secondaryForeground, border: colors.secondary };
    case "plain": return { background: "transparent", text: colors.primary, border: "transparent" };
    case "destructive": return { background: "transparent", text: colors.destructive, border: colors.border };
    default: return { background: colors.primary, text: colors.primaryForeground, border: colors.primary };
  }
}

/** The app's button: 48 pt tall, a light tap haptic, and a spinner while `loading`. */
export function Button({ title, variant = "primary", loading = false, block = true, disabled, onPress, ...props }: ButtonProps) {
  const theme = useTheme();
  const colors = palette(variant, theme);
  const inactive = Boolean(disabled || loading);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={event => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: colors.background, borderColor: colors.border },
        block ? styles.block : styles.inline,
        pressed && !inactive ? styles.pressed : null,
        inactive && !loading ? styles.disabled : null,
      ]}
      {...props}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={colors.text} /> : <Text variant="headline" style={{ color: colors.text }} numberOfLines={1}>{title}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: minTouchTarget + 4, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, justifyContent: "center", paddingHorizontal: spacing[5] },
  block: { alignSelf: "stretch" },
  inline: { alignSelf: "flex-start" },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing[2] },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
});
