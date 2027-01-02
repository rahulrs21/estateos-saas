import { useMemo } from "react";
import { StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useScheme } from "@/theme";
import { todayBand } from "@/theme/tokens";

/** Where a page is scrolled to, for its `StatusStrip`. `also` gets the same event (the footer menu hides on it). */
export function useStripScroll(also?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void) {
  const scrolled = useSharedValue(0);
  const onScroll = useMemo(() => (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrolled.set(event.nativeEvent.contentOffset.y);
    also?.(event);
  }, [scrolled, also]);
  return { scrolled, onScroll };
}

/**
 * For a page whose emerald top scrolls away: the same emerald stays behind the clock and the battery,
 * which are white, so they never lie on a light page. It fades in over the first bit of scrolling.
 */
export function StatusStrip({ scrolled }: { scrolled: SharedValue<number> }) {
  const color = todayBand[useScheme()].from;
  const { top } = useSafeAreaInsets();
  const shown = useAnimatedStyle(() => ({ opacity: interpolate(scrolled.get(), [4, 28], [0, 1], "clamp") }));
  return <Animated.View testID="status-strip" pointerEvents="none" style={[styles.strip, { height: top, backgroundColor: color }, shown]} />;
}

const styles = StyleSheet.create({ strip: { position: "absolute", top: 0, left: 0, right: 0 } });
