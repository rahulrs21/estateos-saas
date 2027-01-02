import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useReducedMotion, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { barHeights } from "@/components/ui/stat-widget";
import { Text } from "@/components/ui/text";
import { useLargeText } from "@/lib/text-scale";
import { onBand } from "@/theme/tokens";

const HEIGHT = 84;
const WIDEST = 24;

/** The bar under a finger at `x`, in a chart of `count` bars. */
export function barAt(x: number, width: number, count: number) {
  "worklet";
  if (width <= 0 || count <= 0) return -1;
  return Math.min(count - 1, Math.max(0, Math.floor((x / width) * count)));
}

/** Bars grow into their figures (childless, out of anyone else's layout). */
const BAR_TRANSITION = { transitionProperty: "height", transitionDuration: 520, transitionTimingFunction: "ease-out" } as const;

/**
 * New leads per day, week or month on the band: the best one in gold, the others in mint, empty ones
 * as a dash. Touch a bar, or slide along them, and its figure takes the place of the line below; it
 * stays until the finger lifts. For screen readers the chart is one line of text.
 */
export function LeadsChart({ values, labels, detail }: {
  values: readonly number[];
  /** The first bar, the best one in words, the last bar. */
  labels: readonly [string, string, string];
  /** "17 Nov: 50 leads", for the bar under the finger. */
  detail: (index: number) => string;
}) {
  const reduceMotion = useReducedMotion();
  const large = useLargeText();
  const [held, setHeld] = useState(-1);
  const [width, setWidth] = useState(0);
  const last = useSharedValue(-1);
  const count = values.length;
  const gesture = useMemo(() => {
    const show = (x: number) => {
      "worklet";
      const index = barAt(x, width, count);
      if (index === last.get()) return;
      last.set(index);
      scheduleOnRN(setHeld, index);
    };
    const end = () => {
      "worklet";
      last.set(-1);
      scheduleOnRN(setHeld, -1);
    };
    // Sideways it follows the finger; up and down stays the page's own scrolling.
    return Gesture.Race(
      Gesture.Pan().activeOffsetX([-8, 8]).failOffsetY([-10, 10]).onUpdate(event => { show(event.x); }).onFinalize(end),
      Gesture.LongPress().minDuration(120).maxDistance(400).onStart(event => { show(event.x); }).onFinalize(end),
    );
  }, [width, count, last]);

  const max = Math.max(0, ...values);
  const heights = barHeights(values, HEIGHT);
  const picked = held >= 0 && held < count;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={labels[1]} style={styles.chart}>
      <GestureDetector gesture={gesture}>
        <View style={styles.bars} onLayout={({ nativeEvent: { layout } }) => setWidth(layout.width)} collapsable={false}>
          {values.map((value, index) => (
            <View key={index} style={styles.slot}>
              <Animated.View
                style={[
                  styles.bar,
                  value > 0 ? null : styles.empty,
                  // Each bar starts a little after the one before, so the chart draws in from the left.
                  reduceMotion ? null : { ...BAR_TRANSITION, transitionDelay: Math.round((index * 420) / count) },
                  { height: heights[index], backgroundColor: value <= 0 ? onBand.empty : value === max ? onBand.peak : onBand.bar, opacity: picked && held !== index ? 0.45 : 1 },
                ]}
              />
            </View>
          ))}
        </View>
      </GestureDetector>
      {picked ? (
        <Text variant="caption" weight="600" style={[styles.held, { color: onBand.text }]}>{detail(held)}</Text>
      ) : (
        <View style={styles.labels}>
          {/* The dates sit under the ends of the chart; with large text only the middle one, the best day, fits. */}
          {labels.map((text, index) => large && index !== 1 ? null : <Text key={index} variant="caption" style={{ color: onBand.muted }}>{text}</Text>)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: 10 },
  bars: { flexDirection: "row", alignItems: "flex-end", height: HEIGHT },
  slot: { flex: 1, height: HEIGHT, paddingHorizontal: 1, justifyContent: "flex-end", alignItems: "center" },
  bar: { width: "100%", maxWidth: WIDEST, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  empty: { borderRadius: 2 },
  labels: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
  held: { textAlign: "center" },
});
