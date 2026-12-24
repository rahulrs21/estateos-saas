import { useCallback, useEffect, useRef, type ComponentRef } from "react";
import { Pressable, StyleSheet, View, type ScrollView } from "react-native";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from "react-native-reanimated";

import { useColors } from "@/theme";

import { Text } from "./text";

const ROW = 40;
/** Two entries show above and below the chosen one. */
const AROUND = 2;

export interface WheelOption<T> { value: T; label: string }

/** The entry a wheel has come to rest on. */
export const entryAt = (offset: number, count: number) => Math.max(0, Math.min(count - 1, Math.round(offset / ROW)));

/** The wheels side by side, with one band across the entries they hold. */
export function Wheels({ children }: { children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.wheels, { backgroundColor: colors.inset }]}>
      <View pointerEvents="none" style={[styles.band, { backgroundColor: colors.circleFill }]} />
      {children}
    </View>
  );
}

/**
 * One wheel of Liquid Glass's Date Reel: turn it, or tap an entry to turn it in. The choice is
 * reported once the wheel rests. For a screen reader it is one adjustable value.
 */
export function Wheel<T extends string | number>({ label, options, value, onChange, grow = 1 }: {
  label: string; options: readonly WheelOption<T>[]; value: T; onChange: (value: T) => void;
  /** Its share of the row. */
  grow?: number;
}) {
  const reduceMotion = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = Math.max(0, options.findIndex(option => option.value === value));
  const offset = useSharedValue(index * ROW);
  const onScroll = useAnimatedScrollHandler(event => { offset.set(event.contentOffset.y); });
  const reported = useRef<T>(value);
  const choose = useCallback((next: number) => {
    const option = options[next];
    if (!option || option.value === value) return;
    reported.current = option.value;
    onChange(option.value);
  }, [options, value, onChange]);
  const turnTo = (next: number) => {
    if (next < 0 || next >= options.length) return;
    scroll.current?.scrollTo({ y: next * ROW, animated: !reduceMotion });
    choose(next);
  };
  // A value set from elsewhere turns the wheel to it; one the wheel itself reported is already there.
  useEffect(() => {
    if (reported.current === value) return;
    reported.current = value;
    scroll.current?.scrollTo({ y: index * ROW, animated: false });
  }, [index, value]);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: options[index]?.label }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={event => turnTo(index + (event.nativeEvent.actionName === "increment" ? 1 : -1))}
      style={[styles.wheel, { flexGrow: grow }]}
    >
      <Animated.ScrollView
        ref={scroll as never}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentOffset={{ x: 0, y: index * ROW }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={ROW}
        decelerationRate="fast"
        contentContainerStyle={styles.entries}
        onMomentumScrollEnd={event => choose(entryAt(event.nativeEvent.contentOffset.y, options.length))}
        onScrollEndDrag={event => {
          // Let go exactly on an entry: no momentum follows.
          const y = event.nativeEvent.contentOffset.y;
          if (Math.abs(y - entryAt(y, options.length) * ROW) < 1) choose(entryAt(y, options.length));
        }}
      >
        {options.map((option, at) => <Entry key={option.value} label={option.label} at={at} offset={offset} flat={reduceMotion} onPress={() => turnTo(at)} />)}
      </Animated.ScrollView>
    </View>
  );
}

/** An entry turns away with the drum, 20 degrees a row. */
function Entry({ label, at, offset, flat, onPress }: { label: string; at: number; offset: SharedValue<number>; flat: boolean; onPress: () => void }) {
  const style = useAnimatedStyle(() => {
    const away = at - offset.get() / ROW;
    const near = Math.min(Math.abs(away), 3);
    return {
      opacity: interpolate(near, [0, 1, 2, 3], [1, 0.62, 0.34, 0]),
      transform: flat ? [] : [{ perspective: 500 }, { rotateX: `${Math.max(-60, Math.min(60, away * -20))}deg` }, { scale: interpolate(near, [0, 3], [1, 0.86]) }],
    };
  });
  return (
    <Pressable onPress={onPress} importantForAccessibility="no" accessible={false}>
      <Animated.View style={[styles.entry, style]}>
        <Text variant="body" weight="600" numberOfLines={1} maxFontSizeMultiplier={1.4} adjustsFontSizeToFit minimumFontScale={0.5}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wheels: { height: ROW * (AROUND * 2 + 1), flexDirection: "row", borderRadius: 20, borderCurve: "continuous", overflow: "hidden", paddingHorizontal: 6 },
  band: { position: "absolute", left: 6, right: 6, top: ROW * AROUND, height: ROW, borderRadius: 14, borderCurve: "continuous" },
  wheel: { flexBasis: 0, flexShrink: 1 },
  entries: { paddingVertical: ROW * AROUND },
  entry: { height: ROW, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
});
