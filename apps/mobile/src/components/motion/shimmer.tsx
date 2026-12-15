import { useEffect, useState } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { Gradient } from "@/design/gradient";
import { cn } from "@/lib/utils";

/**
 * A loading placeholder with a band of light sweeping across it (never a spinner for content).
 * Still with Reduce Motion. Hidden from screen readers; the screen says what is loading.
 */
export function Shimmer({ width = "100%", height = 16, className, rounded }: { width?: DimensionValue; height?: DimensionValue; className?: string; rounded?: number }) {
  const reduceMotion = useReducedMotion();
  const [measured, setMeasured] = useState(0);
  const x = useSharedValue(-1);
  useEffect(() => {
    if (reduceMotion || !measured) return;
    // Constant motion: linear.
    x.set(withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [reduceMotion, measured, x]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * measured }] }));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={event => setMeasured(event.nativeEvent.layout.width)}
      className={cn("overflow-hidden rounded-md bg-muted", className)}
      style={{ width, height, ...(rounded !== undefined ? { borderRadius: rounded } : null) }}
    >
      {reduceMotion ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, sweep]}>
          <Gradient colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.35)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      )}
    </View>
  );
}
