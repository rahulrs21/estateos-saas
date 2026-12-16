import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle, G } from "react-native-svg";

import { seededRandom } from "@/lib/day-night";

/*
 * Concentric hairline rings around one point, each carrying one or two comets: a bright round head
 * and a tail that narrows and fades behind it. Every ring turns at its own pace (a full turn in 28
 * to 60 s), every other one the other way. The comets are drawn once; only a rotate transform
 * moves, on the UI thread. With Reduce Motion it holds one still frame. Decorative: hidden from
 * screen readers. EstateOS's own take on a "circles" hero background (2026-12-16).
 */

export interface CirclesBackgroundProps {
  /** Ring and tail colour. */
  color: string;
  /** The comet heads' colour. */
  accent: string;
  /** Where the rings are centred, as fractions of the box. */
  origin?: { x: number; y: number };
  rings?: number;
  /** Innermost radius and the step to the next ring, in points. */
  size?: number;
  spacing?: number;
  /** How visible the resting rings are (0 to 1). */
  track?: number;
  seed?: number;
  style?: StyleProp<ViewStyle>;
}

/** Tail pieces per comet: more pieces, a smoother fade. */
const TAIL_PIECES = 14;

interface Ring { radius: number; turnMs: number; clockwise: boolean; comets: { start: number; length: number }[] }

export function CirclesBackground({ color, accent, origin = { x: 0.5, y: 0.4 }, rings = 7, size = 44, spacing = 34, track = 0.14, seed = 7, style }: CirclesBackgroundProps) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox(current => (current && current.width === width && current.height === height ? current : { width, height }));
  };

  const ringList = useMemo<Ring[]>(() => {
    const random = seededRandom(seed);
    return Array.from({ length: rings }, (_, index) => {
      const radius = size + index * spacing;
      const circumference = 2 * Math.PI * radius;
      const count = index % 3 === 1 ? 2 : 1;
      return {
        radius,
        turnMs: 28_000 + random() * 32_000,
        clockwise: index % 2 === 0,
        comets: Array.from({ length: count }, (__, comet) => ({
          start: (comet / count + random() * 0.3) * circumference,
          length: circumference * (0.14 + random() * 0.16),
        })),
      };
    });
  }, [rings, size, spacing, seed]);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, style]} onLayout={onLayout}>
      {box
        ? ringList.map((ring, index) => (
          <RingView key={index} ring={ring} cx={box.width * origin.x} cy={box.height * origin.y} color={color} accent={accent} track={track} />
        ))
        : null}
    </View>
  );
}

function RingView({ ring, cx, cy, color, accent, track }: { ring: Ring; cx: number; cy: number; color: string; accent: string; track: number }) {
  const reduceMotion = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    turn.set(withRepeat(withTiming(ring.clockwise ? 360 : -360, { duration: ring.turnMs, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [reduceMotion, ring, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));

  const pad = 10;
  const side = (ring.radius + pad) * 2;
  const center = ring.radius + pad;
  const circumference = 2 * Math.PI * ring.radius;
  const frame = { left: cx - center, top: cy - center, width: side, height: side };

  return (
    <>
      <View style={[styles.ring, frame]}>
        <Svg width={side} height={side}>
          <Circle cx={center} cy={center} r={ring.radius} stroke={color} strokeOpacity={track} strokeWidth={1} fill="none" />
        </Svg>
      </View>
      <Animated.View style={[styles.ring, frame, spin]} renderToHardwareTextureAndroid shouldRasterizeIOS>
        <Svg width={side} height={side}>
          {ring.comets.map((comet, index) => {
            const piece = comet.length / TAIL_PIECES;
            // The head leads in the direction the ring turns: at the far end clockwise, the near end otherwise.
            const headAt = ring.clockwise ? comet.start + comet.length : comet.start;
            const angle = headAt / ring.radius;
            const hx = center + ring.radius * Math.cos(angle);
            const hy = center + ring.radius * Math.sin(angle);
            return (
              <G key={index}>
                {Array.from({ length: TAIL_PIECES }, (_, step) => {
                  const toward = (ring.clockwise ? step + 1 : TAIL_PIECES - step) / TAIL_PIECES;
                  return (
                    <Circle
                      key={step}
                      cx={center}
                      cy={center}
                      r={ring.radius}
                      fill="none"
                      stroke={color}
                      strokeOpacity={0.85 * toward * toward}
                      strokeWidth={0.6 + 1.6 * toward}
                      strokeDasharray={[piece + 0.5, circumference]}
                      strokeDashoffset={-(comet.start + step * piece)}
                    />
                  );
                })}
                <Circle cx={hx} cy={hy} r={7} fill={accent} fillOpacity={0.18} />
                <Circle cx={hx} cy={hy} r={2.6} fill={accent} />
              </G>
            );
          })}
        </Svg>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  ring: { position: "absolute" },
});
