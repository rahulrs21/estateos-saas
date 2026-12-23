import { useEffect } from "react";
import { Platform, StyleSheet, Switch, View } from "react-native";
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";

import { DURATION } from "@/lib/motion";
import { useColors, useGlass } from "@/theme";
import { controlRim } from "@/theme/tokens";

/**
 * The switch at the end of a row. The row is what is pressed and read out, so this is only the
 * picture: the phone's own switch, or in Liquid Glass on Android one whose knob crosses as a drop.
 */
export function Toggle({ value, disabled = false, onValueChange }: { value: boolean; disabled?: boolean; onValueChange: (value: boolean) => void }) {
  const colors = useColors();
  const glass = useGlass();
  if (glass && Platform.OS === "android") return <GlassSwitch value={value} />;
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={onValueChange}
      trackColor={{ true: colors.switchOn, false: colors.switchOff }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={colors.switchOff}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

const WIDTH = 52;
const HEIGHT = 30;
const KNOB = 24;
const PAD = 3;
/** Liquid Glass UI's Switch: the knob overshoots a little (knobBounce 0.3). */
const KNOB_SPRING = { mass: 1, stiffness: 240, damping: 21 } as const;

function GlassSwitch({ value }: { value: boolean }) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const on = useSharedValue(value ? 1 : 0);
  const drop = useSharedValue(0);
  useEffect(() => {
    const to = value ? 1 : 0;
    if (on.get() === to) return;
    if (reduceMotion) { on.set(to); return; }
    on.set(withSpring(to, KNOB_SPRING));
    drop.set(withSequence(withTiming(1, { duration: DURATION.press }), withSpring(0, KNOB_SPRING)));
  }, [value, reduceMotion, on, drop]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(on.get(), [0, 1], [colors.switchOff, colors.switchOn]) }));
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(on.get(), [0, 1], [0, WIDTH - KNOB - PAD * 2]) }, { scaleX: 1 + drop.get() * 0.28 }, { scaleY: 1 - drop.get() * 0.08 }],
  }));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Animated.View style={[styles.track, controlRim, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: WIDTH, height: HEIGHT, borderRadius: HEIGHT / 2, padding: PAD },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: "#FFFFFF" },
});
