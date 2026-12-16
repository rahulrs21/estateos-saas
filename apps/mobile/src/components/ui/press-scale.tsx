import { useState, type ReactNode } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";

/** 120 ms with a strong ease-out: feedback the moment a finger lands (animate-expo standard). */
const PRESS_TRANSITION = {
  transitionProperty: "transform",
  transitionDuration: 120,
  transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
} as const;

export interface PressScaleProps extends Omit<PressableProps, "style" | "children"> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** 0.97 by default; larger cards can take 0.98. */
  scaleTo?: number;
}

/**
 * Press feedback for cards and round buttons: the whole thing shrinks a little on press-in, as a
 * Reanimated CSS transition (no shared value, no per-frame work on the JS thread). With Reduce
 * Motion it dims instead. No haptic: taps are not commits.
 */
export function PressScale({ children, style, scaleTo = 0.97, onPressIn, onPressOut, hitSlop = 8, ...props }: PressScaleProps) {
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
      <Animated.View style={[style, PRESS_TRANSITION, pressed ? (reduceMotion ? { opacity: 0.85 } : { transform: [{ scale: scaleTo }] }) : null]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
