import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { BlurView, GlassView } from "./native-visuals";
import { useReduceTransparency } from "./reduce-transparency";
import { elevation, shape, useTheme } from "./theme";

export type GlassWeight = "subtle" | "regular" | "strong";

/**
 * A frosted surface: Apple's Liquid Glass on iOS 26, a blur with a light tint on earlier iOS, and
 * a translucent tint elsewhere, always with a bright top rim and a soft shadow. Content sits on top.
 * With Reduce Transparency on (iOS accessibility), it is a solid card instead.
 */
export function GlassSurface({ children, style, radius = shape.card, weight = "regular", raised = true }: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  weight?: GlassWeight;
  /** A soft shadow under the surface. */
  raised?: boolean;
}) {
  const theme = useTheme();
  const { materials } = theme;
  const corner = { borderRadius: radius, borderCurve: "continuous" as const };
  const fill = weight === "strong" ? materials.glassStrong : materials.glassFill;
  const solid = useReduceTransparency();

  const layers = solid ? (
    <View style={[StyleSheet.absoluteFill, corner, { backgroundColor: theme.colors.card }]} />
  ) : GlassView ? (
    <GlassView style={[StyleSheet.absoluteFill, corner]} glassEffectStyle={weight === "subtle" ? "clear" : "regular"} />
  ) : BlurView ? (
    <>
      <BlurView style={[StyleSheet.absoluteFill, corner, styles.clip]} intensity={weight === "strong" ? 90 : weight === "subtle" ? 40 : 70} tint={theme.scheme === "dark" ? "systemUltraThinMaterialDark" : "systemUltraThinMaterialLight"} />
      <View style={[StyleSheet.absoluteFill, corner, { backgroundColor: fill, opacity: 0.6 }]} />
    </>
  ) : (
    <View style={[StyleSheet.absoluteFill, corner, { backgroundColor: fill }]} />
  );

  return (
    <View style={[corner, raised ? elevation(theme, 1) : null, style]}>
      {layers}
      {/* The rim: a hairline border, brighter along the top edge. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, corner, { borderWidth: StyleSheet.hairlineWidth, borderColor: materials.glassBorder, borderTopColor: materials.glassRim }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
});
