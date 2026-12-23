import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";

import { EASE_OUT } from "@/lib/motion";
import type { Rect } from "@/lib/opener";
import { useGlassPane } from "@/theme";

/*
 * Liquid Glass's Menu and Popover: the button's own glass flows out and becomes the pane, and flows
 * back when it closes (after Liquid Glass UI's `menu` and `popover`). One view changes its frame; the
 * content keeps its size and comes in once there is room for it.
 */

const EDGE = 12;
const GAP = 8;
const PANE_RADIUS = 26;
/** Closing is a touch faster than opening. */
export const CLOSE_MS = 170;
const OPEN_SPRING = { duration: 420, dampingRatio: 0.8 } as const;

/**
 * Where a pane lies. `beside`: under its button, or above it when there is more room there (a
 * menu). `over`: on its button, growing down from its top edge (a popover). It lines up with the
 * button's outer edge, stays inside the screen, and is never taller than the room it has.
 */
export function placePane(button: Rect, pane: { width: number; height: number }, window: { width: number; height: number }, insets: Pick<EdgeInsets, "top" | "bottom">, side: "beside" | "over"): Rect {
  const top = insets.top + EDGE;
  const bottom = window.height - insets.bottom - EDGE;
  const fromEnd = button.x + button.width / 2 > window.width / 2;
  const wanted = fromEnd ? button.x + button.width - pane.width : button.x;
  const x = Math.max(EDGE, Math.min(wanted, window.width - EDGE - pane.width));
  if (side === "over") {
    const height = Math.min(pane.height, bottom - top);
    return { x, y: Math.max(top, Math.min(button.y, bottom - height)), width: pane.width, height };
  }
  const under = button.y + button.height + GAP;
  const roomUnder = bottom - under;
  const roomAbove = button.y - GAP - top;
  if (pane.height <= roomUnder || roomUnder >= roomAbove) return { x, y: under, width: pane.width, height: Math.min(pane.height, Math.max(roomUnder, 0)) };
  const height = Math.min(pane.height, roomAbove);
  return { x, y: button.y - GAP - height, width: pane.width, height };
}

/** 0 to 1 as something comes in, back to 0 while `closing`; `onGone` once it has left. */
export function useShown(closing: boolean, onGone: () => void, ready = true): SharedValue<number> {
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(0);
  useEffect(() => {
    if (!ready) return;
    if (closing) shown.set(withTiming(0, { duration: CLOSE_MS, easing: EASE_OUT }));
    else shown.set(reduceMotion ? withTiming(1, { duration: 120 }) : withSpring(1, OPEN_SPRING));
  }, [closing, ready, reduceMotion, shown]);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onGone, CLOSE_MS);
    return () => clearTimeout(timer);
  }, [closing, onGone]);
  return shown;
}

export function GlassPopup({ from, side = "beside", width, label, closing, onClose, onGone, children }: {
  /** The button it grows out of. */
  from: Rect;
  side?: "beside" | "over";
  width: number;
  /** What it is, for screen readers. */
  label: string;
  closing: boolean;
  /** A tap outside or Back. */
  onClose: () => void;
  /** It has flowed back; unmount it. */
  onGone: () => void;
  children: ReactNode;
}) {
  const pane = useGlassPane();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [natural, setNatural] = useState<number | null>(null);
  const shown = useShown(closing, onGone, natural !== null);
  const to = placePane(from, { width, height: natural ?? window.height }, window, insets, side);

  const body = useAnimatedStyle(() => {
    const at = reduceMotion ? 1 : shown.get();
    return {
      opacity: Math.min(1, shown.get() * 5),
      left: interpolate(at, [0, 1], [from.x, to.x]),
      top: interpolate(at, [0, 1], [from.y, to.y]),
      width: Math.max(0, interpolate(at, [0, 1], [from.width, to.width])),
      height: Math.max(0, interpolate(at, [0, 1], [from.height, to.height])),
      borderRadius: interpolate(at, [0, 1], [Math.min(from.height / 2, PANE_RADIUS), PANE_RADIUS]),
    };
  });
  const content = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, (shown.get() - 0.3) / 0.5)),
    transform: [{ scale: reduceMotion ? 1 : interpolate(Math.min(1, shown.get()), [0, 1], [1.05, 1]) }],
  }));
  const dim = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.get()) }));

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.fill} pointerEvents={closing ? "none" : "auto"}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: pane?.dim }, dim]}>
          <Pressable style={styles.fill} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} />
        </Animated.View>
        <Animated.View accessibilityViewIsModal accessibilityLabel={label} style={[styles.body, { backgroundColor: pane?.face, outlineColor: pane?.edge }, body]}>
          <Animated.View style={[{ width: to.width, height: to.height }, content]}>
            <ScrollView bounces={false} onContentSizeChange={(_, height) => setNatural(height)} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { position: "absolute", overflow: "hidden", borderCurve: "continuous", outlineWidth: 1, outlineOffset: -1 },
});
