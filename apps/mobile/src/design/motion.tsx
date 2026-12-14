import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { PRESS_IN, PRESS_OUT, PRESS_SCALE, SPRING, staggerDelay } from "@/lib/motion";
import "@/lib/nativewind-interop";

import { Gradient } from "./gradient";
import { Text, type TextProps } from "./text";

/*
 * The app's motion: things rise into place when a screen opens, press with a spring, numbers count
 * up and soft light drifts behind hero areas. Every piece is still with Reduce Motion on, and none
 * of it delays what a person can do: content is usable while it settles.
 */

/** Rises and fades into place the first time it appears; `order` staggers siblings (40 ms apart, up to 8). */
export function Reveal({ order = 0, children, style }: { order?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.delay(staggerDelay(order)).springify().damping(SPRING.damping).stiffness(SPRING.stiffness)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

export interface PressScaleProps extends Omit<PressableProps, "style" | "children"> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** NativeWind classes for the part that scales (the visible control). */
  className?: string;
  /** How far it shrinks while pressed (0.97 by default). */
  scaleTo?: number;
  /** A light tap on the phone's haptics when pressed (on by default). */
  haptic?: boolean;
}

/** A pressable that gives a little spring when pressed, like the controls in the big shopping apps. */
export function PressScale({ children, style, className, scaleTo = PRESS_SCALE, haptic = true, onPressIn, onPressOut, onPress, ...props }: PressScaleProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Pressable
      {...props}
      onPressIn={event => { if (!reduceMotion) scale.set(withSpring(scaleTo, PRESS_IN)); onPressIn?.(event); }}
      onPressOut={event => { scale.set(withSpring(1, PRESS_OUT)); onPressOut?.(event); }}
      onPress={event => {
        if (haptic) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress?.(event);
      }}
    >
      <Animated.View className={className} style={[style, animated]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A number that counts up to its value (and from one value to the next), easing out. */
export function CountUp({ value, duration = 900, ...props }: { value: number; duration?: number } & TextProps) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(0);
  const last = useRef(0);

  useEffect(() => {
    if (reduceMotion) return;
    const from = last.current;
    const started = Date.now();
    let frame = requestAnimationFrame(function tick() {
      const progress = Math.min(1, (Date.now() - started) / duration);
      const next = Math.round(from + (value - from) * (1 - (1 - progress) ** 3));
      last.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduceMotion]);

  return <Text {...props}>{(reduceMotion ? value : shown).toLocaleString("en-US")}</Text>;
}

/** One soft glow: rings of fading colour, denser in the middle, drifting slowly on a loop. */
function Orb({ color, size, top, left, drift, duration, delay }: { color: string; size: number; top: number; left: number; drift: number; duration: number; delay: number }) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true)));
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

/** Soft light drifting behind a hero area, like the moving sky behind the website's hero. Decorative. */
export function FloatingOrbs({ colors, width }: { colors: readonly [string, string, string]; width: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Orb color={colors[0]} size={width * 0.95} top={-width * 0.45} left={-width * 0.35} drift={46} duration={9000} delay={0} />
      <Orb color={colors[1]} size={width * 0.8} top={width * 0.15} left={width * 0.45} drift={56} duration={11000} delay={600} />
      <Orb color={colors[2]} size={width * 0.6} top={width * 0.75} left={-width * 0.15} drift={40} duration={8000} delay={1200} />
    </View>
  );
}

/** A band of light sweeping across a button every few seconds, to draw the eye to it. Decorative. */
export function Shine({ width, height, every = 3600 }: { width: number; height: number; every?: number }) {
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(-120);
  useEffect(() => {
    if (reduceMotion || !width) return;
    x.set(withRepeat(withSequence(withTiming(-120, { duration: 0 }), withDelay(every, withTiming(width + 120, { duration: 900, easing: Easing.inOut(Easing.quad) }))), -1));
    return () => cancelAnimation(x);
  }, [reduceMotion, width, every, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { rotate: "18deg" }] }));
  if (reduceMotion || !width) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.shine, { height: height * 2.4, top: -height * 0.7 }, style]}>
        <Gradient colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.55)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

/** A dot that breathes, for "live" and "needs attention". Decorative. */
export function PulseDot({ color, size = 8 }: { color: string; size?: number }) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    t.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(t);
  }, [reduceMotion, t]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - t.get()), transform: [{ scale: 1 + t.get() * 1.6 }] }));
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color }, halo]} />
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  orb: { position: "absolute", alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", opacity: 0.09 },
  clip: { overflow: "hidden" },
  shine: { position: "absolute", width: 70 },
});
