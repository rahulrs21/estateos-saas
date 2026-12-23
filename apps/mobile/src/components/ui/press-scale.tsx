import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";

import { openingFrom } from "@/lib/opener";
import { useGlass } from "@/theme";

/** 120 ms with a strong ease-out: feedback the moment a finger lands (animate-expo standard). */
const PRESS_TRANSITION = {
  transitionProperty: "transform",
  transitionDuration: 120,
  transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
} as const;

/** Glass gives like a drop: it swells under the finger, a touch past its size, and settles. */
const SWELL_TRANSITION = {
  transitionProperty: "transform",
  transitionDuration: 260,
  transitionTimingFunction: cubicBezier(0.34, 1.45, 0.64, 1),
} as const;

/**
 * Style keys that place the button among its siblings. They belong on the Pressable, the view the
 * parent lays out; on the inner view that shrinks they do nothing (flex: 1 in a row would leave
 * the Pressable as narrow as its content, and text inside would wrap a letter per line).
 */
const OUTER_KEYS = [
  "flex", "flexGrow", "flexShrink", "flexBasis", "alignSelf",
  "position", "top", "right", "bottom", "left", "start", "end", "inset", "zIndex",
  "margin", "marginTop", "marginRight", "marginBottom", "marginLeft", "marginHorizontal", "marginVertical", "marginStart", "marginEnd",
  "width", "minWidth", "maxWidth",
] as const satisfies readonly (keyof ViewStyle)[];
const OUTER = new Set<string>(OUTER_KEYS);

/** Splits a style into the Pressable's layout (outer) and what the shrinking view draws (inner). */
export function splitPressStyle(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const flat = StyleSheet.flatten(style) ?? {};
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) (OUTER.has(key) ? outer : inner)[key] = value;
  // A button that grows (flex: 1) fills the space it gets, on both axes.
  if (outer.flex !== undefined || outer.flexGrow !== undefined) inner.flexGrow = 1;
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

export interface PressScaleProps extends Omit<PressableProps, "style" | "children"> {
  children: ReactNode;
  /** The button's look and its place: placement keys (flex, margins, width…) go on the Pressable. */
  style?: StyleProp<ViewStyle>;
  /** Extra layout for the Pressable itself, after what `style` places there. */
  containerStyle?: StyleProp<ViewStyle>;
  /** 0.97 by default; larger cards can take 0.98. */
  scaleTo?: number;
  /** A control that swells by this much in Liquid Glass (1.06) instead of shrinking. Never for cards: they hold content and stay still. */
  swellTo?: number;
}

/**
 * Press feedback for cards and round buttons: the whole thing shrinks a little on press-in, as a
 * Reanimated CSS transition (no shared value, no per-frame work on the JS thread). With Reduce
 * Motion it dims instead. No haptic: taps are not commits.
 */
export function PressScale({ children, style, containerStyle, scaleTo = 0.97, swellTo, onPress, onPressIn, onPressOut, hitSlop = 8, ...props }: PressScaleProps) {
  const reduceMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const view = useRef<ComponentRef<typeof Pressable>>(null);
  const swells = useGlass() && swellTo !== undefined;
  const { outer, inner } = splitPressStyle(style);
  return (
    <Pressable
      {...props}
      ref={view}
      // A menu opened by this press grows out of this button.
      onPress={onPress ? event => openingFrom(view.current, () => onPress(event)) : undefined}
      style={[outer, containerStyle]}
      hitSlop={hitSlop}
      pressRetentionOffset={16}
      onPressIn={event => { setPressed(true); onPressIn?.(event); }}
      onPressOut={event => { setPressed(false); onPressOut?.(event); }}
    >
      <Animated.View style={[inner, swells ? SWELL_TRANSITION : PRESS_TRANSITION, pressed ? (reduceMotion ? { opacity: 0.85 } : { transform: [{ scale: swells ? swellTo : scaleTo }] }) : null]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
