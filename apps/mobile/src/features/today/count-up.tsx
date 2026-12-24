import { useEffect, useRef, useState } from "react";
import { type TextStyle, type StyleProp } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { Text } from "@/components/ui/text";
import type { TypeStyle } from "@/theme/tokens";

/** ease-out-cubic: quick at first, settling gently on the value. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** The number shown at time t (0 to 1) while counting from `from` to `to`, rounded. */
export function countAt(from: number, to: number, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return Math.round(from + (to - from) * easeOut(clamped));
}

/**
 * A figure that counts up to its value when it first arrives, and to each new value after a
 * refresh (from the old one, never from zero again). With Reduce Motion it shows the value at once.
 * Screen readers read the final value only.
 */
export function CountUp({ value, durationMs = 900, variant, style, format = n => n.toLocaleString("en-GB") }: {
  value: number;
  durationMs?: number;
  /** The type style, for how far it grows with the phone's text size. */
  variant?: TypeStyle;
  style?: StyleProp<TextStyle>;
  format?: (value: number) => string;
}) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion ? value : 0);
  const from = useRef(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) { from.current = value; return; }
    const start = from.current;
    const began = Date.now();
    let frame = 0;
    const tick = () => {
      const t = (Date.now() - began) / durationMs;
      setShown(countAt(start, value, t));
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); from.current = value; };
  }, [value, durationMs, reduceMotion]);

  return <Text variant={variant} style={style} accessibilityLabel={format(value)}>{format(reduceMotion ? value : shown)}</Text>;
}
