import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";

import { AuroraBackground } from "@/components/ui/backgrounds/aurora-background";
import { useColors } from "@/theme";

/** How far above the top the band reaches, so pulling down to refresh never shows its edge. */
const OVERSCROLL = 240;

/**
 * The top of Today: a deep night-green band with the aurora drifting across it, behind the greeting
 * and the new-leads panel, fading into the page below. The same in light and dark mode (the band
 * is always dark, so its text is always white). It scrolls away with the page. Decorative.
 */
export function AuroraBand({ height }: { height: number }) {
  const colors = useColors();
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.band, { top: -OVERSCROLL, height: height + OVERSCROLL }]}>
      <LinearGradient colors={["#020C0A", "#04211B", "#073329"]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      <AuroraBackground reach={0.62} colors={["#6ED4BA", "#2DD4BF", "#38BDF8"]} tipColor="#8B5CF6" />
      <LinearGradient colors={[`${colors.groupedBackground}00`, colors.groupedBackground]} style={styles.fade} />
    </View>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", left: 0, right: 0, overflow: "hidden" },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 90 },
});
