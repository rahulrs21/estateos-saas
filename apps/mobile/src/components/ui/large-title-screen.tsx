import type { ReactElement, ReactNode } from "react";
import { Platform, StyleSheet, View, type RefreshControlProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/theme";
import { space, type ColorToken } from "@/theme/tokens";

import { Text } from "./text";

export interface LargeTitleHeaderProps {
  title: string;
  /** Small caps above the title: Today's "TUESDAY, 15 DECEMBER". */
  eyebrow?: string;
  /** Under the title: Agenda's "2026 · Dubai time", Ask AI's allowance line. */
  subtitle?: string;
  /** 15 pt on Agenda, 13 pt (the default) on Ask AI. */
  subtitleVariant?: "subhead" | "footnote";
  /** Beside the title, aligned to its baseline: Today's "+" and avatar. */
  accessory?: ReactNode;
}

/** The large title block, drawn in the content (Android, Today, and screens without a native large title). */
export function LargeTitleHeader({ title, eyebrow, subtitle, subtitleVariant = "footnote", accessory }: LargeTitleHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          {eyebrow ? <Text variant="eyebrow" color="secondaryLabel">{eyebrow}</Text> : null}
          <Text variant="largeTitle" accessibilityRole="header" style={eyebrow ? styles.afterEyebrow : null}>{title}</Text>
        </View>
        {accessory ? <View style={styles.accessory}>{accessory}</View> : null}
      </View>
      {subtitle ? <Text variant={subtitleVariant} color="secondaryLabel" style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

/** Only the subtitle, under a native iOS large title. */
function SubtitleOnly({ subtitle, subtitleVariant = "footnote" }: { subtitle?: string; subtitleVariant?: "subhead" | "footnote" }) {
  return subtitle ? <Text variant={subtitleVariant} color="secondaryLabel" style={[styles.subtitle, styles.underNative]}>{subtitle}</Text> : null;
}

export interface LargeTitleScreenProps extends LargeTitleHeaderProps {
  /**
   * largeTitle: the stack draws an iOS large title (largeTitleOptions); Android draws it here.
   * plain: a native bar for buttons only, the large title drawn here (pushed screens).
   * none: no native bar; the title, eyebrow and accessory are drawn here under the status bar (Today).
   */
  header?: "largeTitle" | "plain" | "none";
  /** groupedBackground behind lists; surface for Inbox. */
  background?: Extract<ColorToken, "groupedBackground" | "surface">;
  /** Space between the screen's blocks (12 on Today, 18–22 between groups). */
  gap?: number;
  /** Padding around the content; Inbox lists run edge to edge. */
  inset?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** A scrolling screen with a large title, over the grouped background (DESIGN_SPEC.md, section 3). */
export function LargeTitleScreen({
  title, eyebrow, subtitle, subtitleVariant, accessory, header = "largeTitle", background = "groupedBackground", gap = space.groupGap, inset = true,
  refreshControl, contentContainerStyle, children,
}: LargeTitleScreenProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const drawTitle = header !== "largeTitle" || Platform.OS !== "ios";

  // Without a native bar, a translucent strip fades in behind the status bar once content scrolls under it.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(event => { scrollY.set(event.contentOffset.y); });
  const scrim = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [0, 12], [0, 1], "clamp") }));

  return (
    <View style={[styles.screen, { backgroundColor: colors[background] }]}>
      <Animated.ScrollView
        onScroll={header === "none" ? onScroll : undefined}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        refreshControl={refreshControl}
        contentContainerStyle={[
          { gap, paddingBottom: 32 },
          inset ? styles.inset : null,
          header === "none" ? { paddingTop: insets.top + 4 } : null,
          contentContainerStyle,
        ]}
      >
        {drawTitle ? <LargeTitleHeader title={title} eyebrow={eyebrow} subtitle={subtitle} subtitleVariant={subtitleVariant} accessory={accessory} /> : <SubtitleOnly subtitle={subtitle} subtitleVariant={subtitleVariant} />}
        {children}
      </Animated.ScrollView>
      {header === "none" ? (
        <Animated.View pointerEvents="none" style={[styles.scrim, { height: insets.top, backgroundColor: colors.tabBarBg }, scrim]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  inset: { paddingHorizontal: space.screen },
  header: { paddingHorizontal: 4, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  titleText: { flexShrink: 1 },
  afterEyebrow: { marginTop: 2 },
  accessory: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 4 },
  subtitle: { marginTop: 2 },
  underNative: { marginHorizontal: 4, marginTop: -8 },
  scrim: { position: "absolute", top: 0, left: 0, right: 0 },
});
