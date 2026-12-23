import { createContext, useContext, useEffect, type ReactNode } from "react";
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from "react-native-reanimated";

import { EASE_IN_OUT } from "@/lib/motion";
import { useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

/*
 * Placeholder shapes: while a screen loads, it shows its own layout in soft grey blocks instead of a
 * spinner, so the content lands where the eye already is. The blocks pulse gently together (one
 * animation per group), and stay still with Reduce Motion on. Screen readers hear one "Loading".
 */

const Pulse = createContext<SharedValue<number> | null>(null);

/** One pulse for every block inside, so they breathe together; announced once to screen readers. */
export function SkeletonGroup({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) { pulse.set(1); return; }
    pulse.set(withRepeat(withSequence(withTiming(0.55, { duration: 700, easing: EASE_IN_OUT }), withTiming(1, { duration: 700, easing: EASE_IN_OUT })), -1));
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);
  return (
    <Pulse.Provider value={pulse}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={label}>
        {/* The layout (gap, padding) belongs on the view that holds the blocks. */}
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={style}>{children}</View>
      </View>
    </Pulse.Provider>
  );
}

/** A grey block; inside a SkeletonGroup it pulses with the others. */
export function Skeleton({ width = "100%", height = 14, round = 8, style }: { width?: DimensionValue; height?: number; round?: number; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const pulse = useContext(Pulse);
  const animated = useAnimatedStyle(() => ({ opacity: pulse ? pulse.get() : 1 }));
  return <Animated.View style={[{ width, height, borderRadius: round, backgroundColor: dark ? "rgba(255,255,255,0.10)" : colors.monogramBg }, animated, style]} />;
}

/** A card like a lead, conversation, contact or notification: a round avatar, two lines and a pill. */
export function PersonCardSkeleton({ pill = true }: { pill?: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <Skeleton width={46} height={46} round={23} />
        <View style={styles.lines}>
          <Skeleton width="55%" height={16} />
          <Skeleton width="80%" height={12} />
        </View>
      </View>
      {pill ? (
        <View style={styles.between}>
          <Skeleton width={92} height={26} round={13} />
          <Skeleton width={78} height={12} />
        </View>
      ) : null}
    </View>
  );
}

/** A card with a photo on top, like a property or listing. */
export function PhotoCardSkeleton() {
  const colors = useColors();
  return (
    <View style={[styles.photoCard, { backgroundColor: colors.surface }]}>
      <Skeleton height={170} round={0} />
      <View style={styles.photoText}>
        <Skeleton width="40%" height={18} />
        <Skeleton width="75%" height={13} />
        <Skeleton width="55%" height={13} />
      </View>
    </View>
  );
}

/** A list of placeholder cards for a list screen's first load. */
export function ListSkeleton({ label, kind = "person", count = 5 }: { label: string; kind?: "person" | "photo"; count?: number }) {
  return (
    <SkeletonGroup label={label} style={styles.list}>
      {Array.from({ length: count }, (_, index) => (kind === "photo" ? <PhotoCardSkeleton key={index} /> : <PersonCardSkeleton key={index} />))}
    </SkeletonGroup>
  );
}

/** A detail screen's first load under its green header: tiles, then cards of lines. */
export function DetailSkeleton({ label }: { label: string }) {
  const colors = useColors();
  return (
    <SkeletonGroup label={label} style={styles.detail}>
      <View style={styles.tiles}>
        <Skeleton height={64} round={radius.richCard} style={styles.tile} />
        <Skeleton height={64} round={radius.richCard} style={styles.tile} />
      </View>
      {[0, 1, 2].map(index => (
        <View key={index} style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.row}>
            <Skeleton width={32} height={32} round={16} />
            <Skeleton width="40%" height={16} />
          </View>
          <Skeleton width="90%" height={12} />
          <Skeleton width="70%" height={12} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  card: { padding: 14, gap: 14, borderRadius: radius.richCard, borderCurve: "continuous" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  lines: { flex: 1, gap: 8 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  photoCard: { borderRadius: radius.richCard, borderCurve: "continuous", overflow: "hidden" },
  photoText: { padding: 14, gap: 8 },
  detail: { gap: 14 },
  tiles: { flexDirection: "row", gap: 10 },
  tile: { flex: 1 },
});
