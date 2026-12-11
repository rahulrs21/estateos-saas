import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { LinearGradient } from "./native-visuals";

/**
 * A linear gradient, or its first colour where the build has no gradient support yet. Decorative:
 * screen readers skip it.
 */
export function Gradient({ colors, start = { x: 0, y: 0 }, end = { x: 1, y: 1 }, style, children }: {
  colors: readonly [string, string, ...string[]];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  if (!LinearGradient) return <View style={[{ backgroundColor: colors[0] }, style]}>{children}</View>;
  return <LinearGradient colors={colors} start={start} end={end} style={style}>{children}</LinearGradient>;
}

/** Light behind a screen's header: a soft wash of the brand colours fading into the page. */
export function Aurora({ colors, height = 340 }: { colors: readonly [string, string, ...string[]]; height?: number }) {
  return (
    <View pointerEvents="none" style={[styles.aurora, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Gradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 0.35, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  aurora: { position: "absolute", top: 0, left: 0, right: 0 },
});
