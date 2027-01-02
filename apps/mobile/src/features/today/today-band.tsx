import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useScheme } from "@/theme";
import { bandBackground, radius, space, todayBand } from "@/theme/tokens";

/** How far above the top the band reaches, so pulling down to refresh never shows its edge. */
const OVERSCROLL = 320;
/** How far the page's rounded sheet lies over the band. */
export const BAND_OVERLAP = radius.sheet;

/**
 * The top of Today: the greeting, the search, the period and the new-leads figures straight on deep
 * emerald with soft still lights in it. Dark in both modes, so its text is always white. The page
 * below is a rounded sheet over its end. It scrolls away with the page.
 */
export function TodayBand({ children }: { children: ReactNode }) {
  const scheme = useScheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.band, { paddingTop: insets.top + 8 }]}>
      <View pointerEvents="none" style={[styles.above, { backgroundColor: todayBand[scheme].from }]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { experimental_backgroundImage: bandBackground(scheme) }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { paddingHorizontal: space.screen, paddingBottom: BAND_OVERLAP + 22, gap: 18 },
  above: { position: "absolute", left: 0, right: 0, top: -OVERSCROLL, height: OVERSCROLL + 1 },
});
