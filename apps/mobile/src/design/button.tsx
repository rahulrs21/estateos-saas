import { minTouchTarget, spacing } from "@estateos/shared/tokens";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";

import { Gradient } from "./gradient";
import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { elevation, shape, useTheme, type Theme } from "./theme";

export type ButtonVariant = "primary" | "secondary" | "plain" | "destructive";

export interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
  title: string;
  variant?: ButtonVariant;
  loading?: boolean;
  /** Stretch to the container's width (default) or size to the label. */
  block?: boolean;
  icon?: IconName;
}

function palette(variant: ButtonVariant, { colors, materials }: Theme) {
  switch (variant) {
    case "secondary": return { background: colors.secondary, text: colors.secondaryForeground, border: "transparent" };
    case "plain": return { background: "transparent", text: colors.primary, border: "transparent" };
    case "destructive": return { background: "transparent", text: colors.destructive, border: colors.border };
    default: return { background: "transparent", text: materials.brandText, border: "transparent" };
  }
}

/**
 * The app's button: 48 pt tall, a light tap haptic, a gentle press (held still with Reduce Motion
 * on), and a spinner while `loading`. The primary button carries the brand gradient.
 */
export function Button({ title, variant = "primary", loading = false, block = true, icon, disabled, onPress, ...props }: ButtonProps) {
  const theme = useTheme();
  const colors = palette(variant, theme);
  const inactive = Boolean(disabled || loading);
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const primary = variant === "primary";

  const content = (
    <View style={styles.content}>
      {loading ? <ActivityIndicator color={colors.text} /> : (
        <>
          {icon ? <Icon name={icon} size={18} color={colors.text} /> : null}
          <Text variant="headline" style={{ color: colors.text }} numberOfLines={1}>{title}</Text>
        </>
      )}
    </View>
  );

  return (
    <Animated.View style={[block ? styles.block : styles.inline, pressStyle, inactive && !loading ? styles.disabled : null, primary && !inactive ? elevation(theme, 2) : null, styles.round]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: inactive, busy: loading }}
        disabled={inactive}
        onPressIn={() => { if (!reduceMotion) scale.set(withTiming(0.97, { duration: 90 })); }}
        onPressOut={() => { scale.set(withTiming(1, { duration: 140 })); }}
        onPress={event => {
          Haptics.selectionAsync().catch(() => undefined);
          onPress?.(event);
        }}
        style={[styles.base, { backgroundColor: colors.background, borderColor: colors.border }]}
        {...props}
      >
        {primary ? <Gradient colors={theme.materials.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.round]} /> : null}
        {content}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: minTouchTarget + 6, borderRadius: shape.control, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, justifyContent: "center", paddingHorizontal: spacing[5], overflow: "hidden" },
  round: { borderRadius: shape.control, borderCurve: "continuous" },
  block: { alignSelf: "stretch" },
  inline: { alignSelf: "flex-start" },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing[2] },
  disabled: { opacity: 0.45 },
});
