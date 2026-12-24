import { useState } from "react";
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { DURATION, EASE_OUT, SNAP_BACK } from "@/lib/motion";
import type { SlideAnswer } from "@/lib/ask";
import { useColors } from "@/theme";
import { controlRim } from "@/theme/tokens";

import { Glyph } from "./glyph";
import { Text } from "./text";

const HEIGHT = 56;
const PAD = 4;
const THUMB = HEIGHT - PAD * 2;
/** How much of the way counts when the finger lifts (Liquid Glass UI's threshold). */
const THRESHOLD = 0.9;

type Phase = "idle" | "pending" | "done" | "failed";

/**
 * Liquid Glass's Slide to Confirm, for what cannot be undone: a stray tap does nothing. The thumb
 * carried to the end starts the work and waits there for it; let go early or refused, it springs
 * back. For a screen reader it is a button: double tap confirms.
 */
export function SlideToConfirm({ label, pending, done, failed, run, onWorking, onDone }: SlideAnswer & {
  /** While the work runs, so nothing else can be pressed. */
  onWorking?: (working: boolean) => void;
  onDone?: () => void;
}) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("idle");
  const [width, setWidth] = useState(0);
  const travel = Math.max(0, width - THUMB - PAD * 2);
  const x = useSharedValue(0);
  const still = phase === "idle" || phase === "failed";

  const confirm = async () => {
    if (!still) return;
    x.set(reduceMotion ? travel : withTiming(travel, { duration: DURATION.exit, easing: EASE_OUT }));
    setPhase("pending");
    onWorking?.(true);
    try {
      await run();
      setPhase("done");
      AccessibilityInfo.announceForAccessibility(done);
      onDone?.();
    } catch {
      x.set(reduceMotion ? 0 : withSpring(0, SNAP_BACK));
      setPhase("failed");
      onWorking?.(false);
      AccessibilityInfo.announceForAccessibility(failed);
    }
  };
  const start = () => { void confirm(); };
  const slide = Gesture.Pan()
    .enabled(still && travel > 0)
    .activeOffsetX([-6, 6])
    .onUpdate(event => { x.set(Math.max(0, Math.min(travel, event.translationX))); })
    .onEnd(event => {
      if (event.translationX >= travel * THRESHOLD) scheduleOnRN(start);
      else x.set(withSpring(0, { ...SNAP_BACK, velocity: event.velocityX }));
    });

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const fill = useAnimatedStyle(() => ({ width: THUMB + PAD * 2 + x.get(), opacity: interpolate(x.get(), [0, 24], [0, 1], "clamp") }));
  const words = useAnimatedStyle(() => ({ opacity: travel ? interpolate(x.get(), [0, travel * 0.6], [1, 0], "clamp") : 1 }));

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={still ? (phase === "failed" ? failed : label) : phase === "pending" ? pending : done}
      accessibilityState={{ busy: phase === "pending", disabled: !still }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={() => { if (still) void confirm(); }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.fill }]}
    >
      <Animated.View style={[styles.fillBar, { backgroundColor: colors.destructive }, fill]} />
      {still
        ? <Animated.View style={[styles.words, words]}><Text variant="subhead" weight="600" numberOfLines={2} style={styles.center} color={phase === "failed" ? "destructive" : "label"}>{phase === "failed" ? failed : label}</Text></Animated.View>
        : <View style={styles.words}><Text variant="subhead" weight="600" numberOfLines={1} style={{ color: colors.onTint }}>{phase === "pending" ? pending : done}</Text></View>}
      <GestureDetector gesture={slide}>
        <Animated.View style={[styles.thumb, controlRim, thumb]}>
          {phase === "pending"
            ? <ActivityIndicator color={THUMB_INK} />
            : <Glyph name={phase === "done" ? "checkmark" : "arrowRight"} size={18} color={THUMB_INK} weight="bold" />}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/** Dark ink on the white thumb, in both modes. */
const THUMB_INK = "#7A000C";

const styles = StyleSheet.create({
  track: { minHeight: HEIGHT, borderRadius: HEIGHT / 2, overflow: "hidden", justifyContent: "center" },
  fillBar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: HEIGHT / 2 },
  words: { alignItems: "center", paddingVertical: 6, paddingHorizontal: THUMB + PAD * 2 + 4 },
  center: { textAlign: "center" },
  thumb: { position: "absolute", left: PAD, top: PAD, width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
});
