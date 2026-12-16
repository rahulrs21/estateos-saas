import { LinearGradient } from "expo-linear-gradient";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useColors } from "@/theme";

import { Glyph } from "./glyph";
import { PressScale } from "./press-scale";
import { Text } from "./text";

/**
 * The rich look's main action ("Add Lead", "Book Viewing"): a 56 pt deep green gradient pill with
 * the title in white and a round white arrow. Dimmed while it cannot be pressed; a spinner while busy.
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
  const off = disabled || busy;
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[style, disabled && !busy ? styles.dim : null]}
    >
      <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.button}>
        {busy
          ? <ActivityIndicator color="#FFFFFF" accessibilityLabel={busyLabel} />
          : <Text variant="headline" numberOfLines={1} style={{ color: colors.onHero }}>{title}</Text>}
        <View style={styles.arrow}><Glyph name="arrowRight" size={14} color={colors.heroEnd} weight="bold" /></View>
      </LinearGradient>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: { height: 56, borderRadius: 28, borderCurve: "continuous", flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 56 },
  arrow: { position: "absolute", right: 8, width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.5 },
});
