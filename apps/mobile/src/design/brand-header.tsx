import { spacing } from "@estateos/shared/tokens";
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HERO_BAND, HERO_GLOW } from "./brand";
import { Gradient } from "./gradient";
import { FloatingOrbs, Reveal } from "./motion";
import { Text } from "./text";

/**
 * A tab's header band, in the style of Home and the welcome screen: deep brand teal with drifting
 * light, a title and a line above it that rise in, actions on the right, and the screen's search
 * and filters (children) inside the band. The status bar turns light while the screen shows.
 */
export function BrandHeader({ title, eyebrow, actions, children }: { title: string; eyebrow?: string; actions?: ReactNode; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  return (
    <View style={[styles.band, { paddingTop: insets.top + spacing[3] }]}>
      {focused ? <StatusBar style="light" /> : null}
      <Gradient colors={HERO_BAND} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <FloatingOrbs colors={HERO_GLOW} width={width} />
      <Reveal order={0}>
        <View style={styles.row}>
          <View style={styles.text}>
            {eyebrow ? <Text variant="footnote" weight="700" numberOfLines={1} style={styles.eyebrow}>{eyebrow}</Text> : null}
            <Text variant="largeTitle" accessibilityRole="header" numberOfLines={2} style={styles.title}>{title}</Text>
          </View>
          {actions ? <View style={styles.actions}>{actions}</View> : null}
        </View>
      </Reveal>
      {children ? <Reveal order={1} style={styles.children}>{children}</Reveal> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { overflow: "hidden", borderBottomLeftRadius: 30, borderBottomRightRadius: 30, borderCurve: "continuous", paddingBottom: spacing[4], gap: spacing[4] },
  row: { flexDirection: "row", alignItems: "flex-end", gap: spacing[3], paddingHorizontal: spacing[5] },
  text: { flex: 1, gap: 2 },
  eyebrow: { color: "rgba(255,255,255,0.85)", textTransform: "uppercase", letterSpacing: 0.8 },
  title: { color: "#ffffff" },
  actions: { flexDirection: "row", gap: spacing[2], paddingBottom: 4 },
  children: { gap: spacing[3] },
});
