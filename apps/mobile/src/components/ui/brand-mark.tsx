import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";

/** The bars of the EstateOS mark on the web's 64-unit grid (src/app/icon.svg). */
const BARS = [
  { x: 15, y: 31, height: 19 },
  { x: 28, y: 14, height: 36 },
  { x: 41, y: 24, height: 26 },
] as const;

/**
 * The EstateOS mark: three white bars on a brand-teal tile, as on the website and the app icon.
 * Decorative: whatever contains it names it for screen readers.
 */
export function BrandMark({ size = 44, colors = ["#0b866b", "#065f4f"] }: { size?: number; colors?: readonly [string, string, ...string[]] }) {
  const unit = size / 64;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.tile, { borderRadius: 17 * unit }]}>
        {BARS.map(bar => (
          <View
            key={bar.x}
            style={[styles.bar, { left: bar.x * unit, top: bar.y * unit, width: 9 * unit, height: bar.height * unit, borderRadius: 2 * unit }]}
          />
        ))}
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden" },
  bar: { position: "absolute", backgroundColor: "#ffffff" },
});
