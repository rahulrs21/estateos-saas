import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { seededRandom } from "@/lib/day-night";

/*
 * Curtains of northern light across the top of the box: each curtain is a row of fine vertical
 * rays whose lower ends follow a slow wave, bright near that edge and fading up to their tips.
 * Curtains drift sideways and breathe in height (only transforms move, on the UI thread), over a
 * few still stars. With Reduce Motion it holds one still frame. Decorative: hidden from screen
 * readers. EstateOS's own take on an "aurora" hero background (2026-12-16).
 */

export interface AuroraBackgroundProps {
  /** One colour per curtain, from the edge colour of the front curtain backwards. */
  colors?: readonly string[];
  /** The tips' colour, where the light thins out. */
  tipColor?: string;
  /** How far down the box the light reaches (0 to 1). */
  reach?: number;
  stars?: boolean;
  seed?: number;
  style?: StyleProp<ViewStyle>;
}

/** Ray width in points; the rays touch, so the curtain reads as one sheet with fine streaks. */
const RAY = 4;

interface Curtain { color: string; rays: { x: number; top: number; height: number; opacity: number }[]; driftMs: number; delayMs: number; drift: number }

export function AuroraBackground({ colors = ["#6ED4BA", "#2DD4BF", "#38BDF8"], tipColor = "#8B5CF6", reach = 0.55, stars = true, seed = 3, style }: AuroraBackgroundProps) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox(current => (current && current.width === width && current.height === height ? current : { width, height }));
  };

  const scene = useMemo(() => {
    if (!box) return null;
    const random = seededRandom(seed);
    // Curtains are wider than the box so drifting never shows their ends.
    const span = box.width * 1.7;
    const base = box.height * reach;
    const curtains: Curtain[] = colors.map((color, layer) => {
      const phase = random() * Math.PI * 2;
      const frequency = (1.6 + layer * 0.7) / span;
      const amplitude = box.height * (0.05 + layer * 0.015);
      const lift = layer * box.height * 0.06;
      const rays = [];
      for (let x = 0; x < span; x += RAY) {
        const edge = base - lift
          + amplitude * Math.sin(x * frequency * Math.PI * 2 + phase)
          + amplitude * 0.45 * Math.sin(x * frequency * Math.PI * 5.3 + phase * 1.7);
        const height = edge * (0.55 + random() * 0.4);
        rays.push({ x, top: edge - height, height, opacity: 0.35 + random() * 0.65 });
      }
      return { color, rays, driftMs: 9000 + layer * 2600, delayMs: layer * 1300, drift: 26 + layer * 14 };
    });
    const starList = stars
      ? Array.from({ length: 46 }, () => ({ x: random() * box.width, y: random() * box.height * 0.8, r: 0.5 + random() * 1.1, opacity: 0.25 + random() * 0.6 }))
      : [];
    return { span, curtains, starList };
  }, [box, colors, reach, stars, seed]);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, style]} onLayout={onLayout}>
      {box && scene ? (
        <>
          {scene.starList.length ? (
            <Svg width={box.width} height={box.height} style={StyleSheet.absoluteFill}>
              {scene.starList.map((star, index) => <Circle key={index} cx={star.x} cy={star.y} r={star.r} fill="#FFFFFF" fillOpacity={star.opacity} />)}
            </Svg>
          ) : null}
          {/* Back curtains first, so the front one (the first colour) is drawn on top. */}
          {[...scene.curtains].reverse().map((curtain, index) => (
            <CurtainView key={index} curtain={curtain} id={`aurora-${index}`} tipColor={tipColor} span={scene.span} width={box.width} height={box.height} />
          ))}
        </>
      ) : null}
    </View>
  );
}

function CurtainView({ curtain, id, tipColor, span, width, height }: { curtain: Curtain; id: string; tipColor: string; span: number; width: number; height: number }) {
  const reduceMotion = useReducedMotion();
  const drift = useSharedValue(0);
  const breathe = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    const ease = Easing.inOut(Easing.sin);
    drift.set(withDelay(curtain.delayMs, withRepeat(withTiming(1, { duration: curtain.driftMs, easing: ease }), -1, true)));
    breathe.set(withDelay(curtain.delayMs, withRepeat(withTiming(0, { duration: curtain.driftMs * 0.73, easing: ease }), -1, true)));
    return () => { cancelAnimation(drift); cancelAnimation(breathe); };
  }, [reduceMotion, curtain, drift, breathe]);
  const move = useAnimatedStyle(() => ({
    opacity: 0.75 + breathe.get() * 0.25,
    transform: [
      { translateX: (drift.get() - 0.5) * 2 * curtain.drift },
      { scaleY: 0.92 + breathe.get() * 0.12 },
    ],
  }));

  return (
    <Animated.View
      style={[styles.curtain, { left: -(span - width) / 2, width: span, height }, move]}
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
    >
      <Svg width={span} height={height}>
        <Defs>
          {/* Per ray (its own box): clear at the tip, the curtain colour near the lower edge, then a quick fade. */}
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tipColor} stopOpacity={0} />
            <Stop offset="0.55" stopColor={tipColor} stopOpacity={0.12} />
            <Stop offset="0.86" stopColor={curtain.color} stopOpacity={0.62} />
            <Stop offset="1" stopColor={curtain.color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {curtain.rays.map(ray => (
          <Rect key={ray.x} x={ray.x} y={ray.top} width={RAY} height={ray.height} fill={`url(#${id})`} opacity={ray.opacity} />
        ))}
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  curtain: { position: "absolute", top: 0, transformOrigin: "top" },
});
