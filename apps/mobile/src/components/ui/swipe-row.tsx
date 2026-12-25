import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { SNAP_BACK } from "@/lib/motion";

/** Sideways travel (pt) that makes a touch a swipe of the row. */
export const SWIPE_AFTER = 18;
/** Up or down travel (pt) that makes it a scroll of the list, for good: Android starts scrolling at 8. */
export const SCROLL_AFTER = 8;
/** How far the finger moves for each point the row does, and how far opens it. */
const FRICTION = 1.6;
const OPEN_AFTER = 48;

/** Where a row rests when let go: open on the left (1), the right (-1), or closed (0). */
export function restingSide(x: number, velocityX: number, left: number, right: number): -1 | 0 | 1 {
  "worklet";
  const landing = x + velocityX * 0.05;
  if (left > 0 && landing > OPEN_AFTER / FRICTION && x > 0) return 1;
  if (right > 0 && landing < -OPEN_AFTER / FRICTION && x < 0) return -1;
  return 0;
}

/** Only one row is open at a time, as in mail apps. */
let closeOpenRow: (() => void) | null = null;

/**
 * A row that swipes sideways to show actions behind it. It decides between a swipe and a scroll by
 * which way the finger goes first, and a scroll stays a scroll: Gesture Handler's own Swipeable
 * takes over after 10 pt sideways however far the finger has gone up or down, and a thumb's arc
 * always drifts that much, so lists of its rows hardly scroll. Screen readers do not swipe: the
 * hidden actions are left out for them, so the row itself must offer the same ones.
 */
export function SwipeRow({ id, left, right, children }: {
  /** The record shown: a recycled list row closes when it changes. */
  id: string;
  left?: (progress: SharedValue<number>, close: () => void) => ReactNode;
  right?: (progress: SharedValue<number>, close: () => void) => ReactNode;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const leftWidth = useSharedValue(0);
  const rightWidth = useSharedValue(0);
  const [open, setOpen] = useState(false);
  const [shownId, setShownId] = useState(id);
  if (id !== shownId) { setShownId(id); setOpen(false); }
  useEffect(() => { x.set(0); }, [id, x]);

  const close = () => { x.set(reduceMotion ? 0 : withSpring(0, SNAP_BACK)); setOpen(false); };
  useEffect(() => {
    if (!open) return;
    const shut = () => { x.set(reduceMotion ? 0 : withSpring(0, SNAP_BACK)); setOpen(false); };
    closeOpenRow?.();
    closeOpenRow = shut;
    return () => { if (closeOpenRow === shut) closeOpenRow = null; };
  }, [open, reduceMotion, x]);

  const swipe = Gesture.Pan()
    .activeOffsetX([-SWIPE_AFTER, SWIPE_AFTER])
    .failOffsetY([-SCROLL_AFTER, SCROLL_AFTER])
    .onStart(() => { start.set(x.get()); })
    .onUpdate(event => { x.set(Math.max(-rightWidth.get(), Math.min(leftWidth.get(), start.get() + event.translationX / FRICTION))); })
    .onEnd(event => {
      const side = restingSide(x.get(), event.velocityX, leftWidth.get(), rightWidth.get());
      const target = side === 1 ? leftWidth.get() : side === -1 ? -rightWidth.get() : 0;
      x.set(reduceMotion ? target : withSpring(target, { ...SNAP_BACK, velocity: event.velocityX / FRICTION }));
      scheduleOnRN(setOpen, side !== 0);
    });

  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const leftProgress = useDerivedValue(() => (leftWidth.get() ? Math.max(0, x.get() / leftWidth.get()) : 0));
  const rightProgress = useDerivedValue(() => (rightWidth.get() ? Math.max(0, -x.get() / rightWidth.get()) : 0));
  const behind = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", pointerEvents: open ? "auto" : "none" } as const;
  return (
    <View>
      {left ? <View {...behind} style={[styles.side, styles.left]} onLayout={event => leftWidth.set(event.nativeEvent.layout.width)}>{left(leftProgress, close)}</View> : null}
      {right ? <View {...behind} style={[styles.side, styles.right]} onLayout={event => rightWidth.set(event.nativeEvent.layout.width)}>{right(rightProgress, close)}</View> : null}
      <GestureDetector gesture={swipe}>
        <Animated.View style={moved}>
          {children}
          {/* A tap on an open row closes it instead of opening the record. */}
          {open ? <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={close} /> : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  side: { position: "absolute", top: 0, bottom: 0, flexDirection: "row" },
  left: { left: 0 },
  right: { right: 0 },
});
