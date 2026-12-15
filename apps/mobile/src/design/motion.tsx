import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, cubicBezier, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";

import { DURATION, EASE_IN_OUT, EASE_OUT, PRESS_SCALE, staggerDelay } from "@/lib/motion";
import "@/lib/nativewind-interop";

/*
 * The app's motion pieces (Emil Kowalski's animate-expo standard; see src/lib/motion.ts). Press
 * feedback everywhere, entrances only on rare screens, ambient light only on the welcome screen.
 * Every piece respects Reduce Motion.
 */

/**
 * Rises and fades in the first time it appears; `order` staggers siblings. For rare screens only
 * (welcome): never on a screen opened all day, and never on a row of a virtualized list (rows are
 * recycled, so the entrance would replay while scrolling).
 */
export function Reveal({ order = 0, children, style }: { order?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useReducedMotion();
  const entering = useMemo(() => FadeInDown.duration(DURATION.enter).easing(EASE_OUT).delay(staggerDelay(order)), [order]);
  return <Animated.View entering={reduceMotion ? undefined : entering} style={style}>{children}</Animated.View>;
}

export interface PressScaleProps extends Omit<PressableProps, "style" | "children"> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** NativeWind classes for the part that scales (the visible control). */
  className?: string;
  /** How far it shrinks while pressed (0.97: anything larger belongs to rarer moments). */
  scaleTo?: number;
}

/**
 * Press feedback for every pressable: 3% smaller in 120 ms with a strong ease-out, on press-in, as
 * a Reanimated CSS transition (no shared value, no per-frame work). With Reduce Motion it dims
 * instead of scaling. No haptic here: haptics belong to commits (a snap, a success), not to taps.
 */
export function PressScale({ children, style, className, scaleTo = PRESS_SCALE, onPressIn, onPressOut, hitSlop = 8, ...props }: PressScaleProps) {
  const reduceMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...props}
      hitSlop={hitSlop}
      pressRetentionOffset={16}
      onPressIn={event => { setPressed(true); onPressIn?.(event); }}
      onPressOut={event => { setPressed(false); onPressOut?.(event); }}
    >
      <Animated.View
        className={className}
        style={[
          style,
          PRESS_TRANSITION,
          pressed ? (reduceMotion ? { opacity: 0.85 } : { transform: [{ scale: scaleTo }] }) : null,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** One soft glow: rings of fading colour, denser in the middle, drifting slowly on a loop. */
function Orb({ color, size, top, left, drift, duration, delay }: { color: string; size: number; top: number; left: number; drift: number; duration: number; delay: number }) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: EASE_IN_OUT }), -1, true)));
    return () => cancelAnimation(t);
  }, [reduceMotion, t, duration, delay]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: (t.get() - 0.5) * drift },
      { translateY: (0.5 - t.get()) * drift * 0.6 },
      { scale: 1 + t.get() * 0.12 },
    ],
  }));
  return (
    <Animated.View style={[styles.orb, { width: size, height: size, top, left }, style]}>
      {[1, 0.78, 0.56, 0.36].map(ratio => (
        <View key={ratio} style={[styles.ring, { width: size * ratio, height: size * ratio, borderRadius: (size * ratio) / 2, backgroundColor: color }]} />
      ))}
    </Animated.View>
  );
}

/**
 * Soft light drifting behind the welcome screen, like the website's moving sky. Rare-screen
 * delight only: never behind a screen opened all day. Decorative.
 */
export function FloatingOrbs({ colors, width }: { colors: readonly [string, string, string]; width: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Orb color={colors[0]} size={width * 0.95} top={-width * 0.45} left={-width * 0.35} drift={46} duration={9000} delay={0} />
      <Orb color={colors[1]} size={width * 0.8} top={width * 0.15} left={width * 0.45} drift={56} duration={11000} delay={600} />
      <Orb color={colors[2]} size={width * 0.6} top={width * 0.75} left={-width * 0.15} drift={40} duration={8000} delay={1200} />
    </View>
  );
}

/**
 * The press transition, for Reanimated's CSS transitions (outside StyleSheet.create, whose types
 * are React Native's own). Reanimated takes its own cubicBezier(), not a CSS cubic-bezier() string:
 * the string throws on device ("Invalid predefined timing function").
 */
const PRESS_TRANSITION = {
  transitionProperty: "transform",
  transitionDuration: DURATION.press,
  transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
} as const;

const styles = StyleSheet.create({
  orb: { position: "absolute", alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", opacity: 0.09 },
});
