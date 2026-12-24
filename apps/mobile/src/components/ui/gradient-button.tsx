import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";

import { useColors, useGlass } from "@/theme";
import { controlRim } from "@/theme/tokens";

import { Glyph } from "./glyph";
import { PressScale } from "./press-scale";
import { Text } from "./text";

/**
 * The rich look's main action ("Add Lead", "Book Viewing"): a 56 pt deep green gradient pill with
 * the title in white and a round white arrow. Dimmed while it cannot be pressed; a spinner while busy.
 * In Liquid Glass it is the Action Button: the arrow floats apart as a droplet and melts in to work.
 */
export function GradientButton({ title, onPress, disabled = false, busy = false, busyLabel, style }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  /** For screen readers while busy ("Adding"). */
  busyLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const glass = useGlass();
  const off = disabled || busy;
  return (
    <PressScale
      scaleTo={0.98}
      swellTo={1.02}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[style, disabled && !busy ? styles.dim : null]}
    >
      {glass ? <Droplet title={title} busy={busy} busyLabel={busyLabel} /> : (
      <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.button}>
        {busy
          ? <ActivityIndicator color="#FFFFFF" accessibilityLabel={busyLabel} />
          : <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: colors.onHero }}>{title}</Text>}
        <View style={styles.arrow}><Glyph name="arrowRight" size={14} color={colors.heroEnd} weight="bold" /></View>
      </LinearGradient>
      )}
    </PressScale>
  );
}

/** The gap the droplet floats in, and the spring that closes it (Liquid Glass UI's Action Button). */
const APART = 64;
const MERGE_SPRING = { mass: 1, stiffness: 210, damping: 22 } as const;

/** The body and its droplet: apart while idle, one body with the label and a spinner while it works. */
function Droplet({ title, busy, busyLabel }: { title: string; busy: boolean; busyLabel?: string }) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const apart = useSharedValue(busy ? 0 : 1);
  useEffect(() => {
    const to = busy ? 0 : 1;
    apart.set(reduceMotion ? to : withSpring(to, MERGE_SPRING));
  }, [busy, reduceMotion, apart]);
  const body = useAnimatedStyle(() => ({ right: Math.max(0, apart.get() * APART) }));
  return (
    <View style={styles.glass}>
      <Animated.View style={[styles.body, body]}>
        <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.bodyFill, controlRim]}>
          <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: colors.onHero }}>{busy && busyLabel ? `${busyLabel}…` : title}</Text>
        </LinearGradient>
      </Animated.View>
      <View style={[styles.droplet, { backgroundColor: colors.heroEnd }, busy ? null : controlRim]}>
        {busy ? <ActivityIndicator color={colors.onHero} accessibilityLabel={busyLabel} /> : <Glyph name="arrowRight" size={18} color={colors.onHero} weight="bold" />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 56, paddingVertical: 8, borderRadius: 28, borderCurve: "continuous", flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 56 },
  arrow: { position: "absolute", right: 8, width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  glass: { minHeight: 56 },
  body: { position: "absolute", left: 0, top: 0, bottom: 0 },
  bodyFill: { flex: 1, borderRadius: 28, borderCurve: "continuous", alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  droplet: { position: "absolute", right: 0, top: 0, width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.5 },
});
