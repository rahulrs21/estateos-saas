import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, ActivityIndicator, BackHandler, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";

import { leaveWorking, setShowing, startWorking, stopWorking, type Success } from "@/lib/action-done";
import { successHold } from "@/lib/action-hold";
import { openingFrom } from "@/lib/opener";
import { useColors } from "@/theme";
import { dangerFace } from "@/theme/tokens";

import { actionPadding, actionShape, actionSlot, apartAt, mergedAt } from "./action-shape";
import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** large: pinned at the bottom of a screen or sheet. inline: inside a card. */
const SIZES = { large: { height: 56, gap: 10, icon: 19 }, inline: { height: 46, gap: 8, icon: 16 } } as const;
/** The droplet melts in with a little give, and splits off again the same way. */
const MELT = { mass: 1, stiffness: 230, damping: 21 } as const;
const SWELL = { mass: 1, stiffness: 260, damping: 15 } as const;
/** Letter by letter, each a hundredth of a second after the one before. */
const LETTER = { time: 250, gap: 12 } as const;
/** The button keeps its height, so its words grow to what fits in it. */
const TEXT_CAP = { large: 1.6, inline: 1.4 } as const;
/** The length of the check's line, so it can draw itself. */
const CHECK = 25;
/** The light when it has worked: a flash from the middle, then a glimmer the words stay readable in (tokens.test.ts). */
const GLOW = 0.5;
const GLOW_REST = 0.12;
/** Room beside the button for the spring: splitting again, both ends swing out a little before they settle. */
const BLEED = 14;
/** After the screen has moved on, a button that is still there splits again. */
const SPLIT_AGAIN = 650;

export interface ActionButtonProps {
  title: string;
  onPress: () => void;
  size?: keyof typeof SIZES;
  /** filled: the one main action. quiet: a tinted one beside or under it ("Move to Viewing", "Summarize Lead"). danger: it ends or deletes something. */
  tone?: "filled" | "quiet" | "danger";
  /** The action runs: the droplet melts in, and the button says `busyLabel`. */
  busy?: boolean;
  busyLabel?: string;
  /** The last try did not work: the button offers another one. */
  failed?: boolean;
  disabled?: boolean;
  /** The sign in the droplet. */
  symbol?: SymbolName;
  /** Fills the row's free space ("Approve" beside "Reject"). */
  grow?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The one main action of a screen, after Liquid Glass UI's Action Button. Its arrow floats apart as a
 * droplet; pressed, the droplet stretches back on a neck of glass and melts in; while the action runs
 * the button is one pill with a spinner; when it has worked the glass swells, lights up from its middle
 * and a check draws itself in (`useFinish`); when it has not, the droplet splits off again. The same in
 * both looks. With Reduce Motion the words and signs change without moving.
 */
export function ActionButton({ title, onPress, size = "large", tone = "filled", busy = false, busyLabel, failed = false, disabled = false, symbol = "arrowRight", grow = false, accessibilityHint, style }: ActionButtonProps) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const { height, gap, icon } = SIZES[size];
  const quiet = tone === "quiet";
  const ink = quiet ? colors.tint : colors.onAction;
  const face = tone === "danger" ? dangerFace : { start: colors.actionStart, end: colors.actionEnd, glow: colors.actionGlow };
  const line = quiet ? colors.tint : "#FFFFFF";
  const view = useRef<ComponentRef<typeof Pressable>>(null);
  const [width, setWidth] = useState(0);
  const [words, setWords] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  /** The action has run since the last press: only then do the words change letter by letter. A press the form itself refused is not a failed try. */
  const [ran, setRan] = useState(false);
  if (busy && !ran) setRan(true);
  const state = done !== null ? "done" : busy ? "busy" : "idle";
  const merged = state !== "idle";
  const label = done ?? (busy ? busyLabel ?? title : failed && ran ? "Try Again" : title);

  // Words longer than their place (large text, a narrow phone) shrink to fit it.
  const space = merged ? width - actionPadding(height) - actionSlot(height) : width - height - gap - actionPadding(height) * 1.5;
  const fit = width && words ? Math.min(1, space / words) : 1;

  const left = useSharedValue(0);
  const right = useSharedValue(0);
  const drop = useSharedValue(0);
  const join = useSharedValue(0);
  const press = useSharedValue(0);
  const swell = useSharedValue(0);
  const light = useSharedValue(0);
  const check = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (!width) return;
    const to = merged ? mergedAt(width, height, words * fit) : apartAt(width, height, gap);
    const jump = reduceMotion || !placed.current;
    placed.current = true;
    left.set(jump ? to.left : withSpring(to.left, MELT));
    right.set(jump ? to.right : withSpring(to.right, MELT));
    drop.set(jump ? to.drop : withSpring(to.drop, MELT));
    join.set(jump ? Number(merged) : withSpring(Number(merged), MELT));
  }, [width, height, gap, words, fit, merged, reduceMotion, left, right, drop, join]);

  useEffect(() => {
    const on = state === "done";
    if (reduceMotion) { check.set(Number(on)); return; }
    check.set(on ? withDelay(90, withTiming(1, { duration: 420, easing: Easing.bezier(0.23, 1, 0.32, 1) })) : 0);
    swell.set(withSpring(Number(on), SWELL));
    light.set(on ? withSequence(withTiming(1, { duration: 200 }), withTiming(GLOW_REST / GLOW, { duration: 480 })) : withTiming(0, { duration: 320 }));
  }, [state, reduceMotion, check, swell, light]);

  /* What the screen does next waits while the button says it worked; only once, and never after the button is gone. */
  const next = useRef<Success | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const moveOn = useCallback(() => {
    clearTimeout(timer.current);
    setShowing(null);
    const success = next.current;
    next.current = null;
    success?.leave();
    timer.current = setTimeout(() => setDone(null), SPLIT_AGAIN);
  }, []);
  const play = useCallback((success: Success) => {
    clearTimeout(timer.current);
    next.current = success;
    setDone(success.message);
    setShowing(moveOn);
    AccessibilityInfo.announceForAccessibility(success.message);
    timer.current = setTimeout(moveOn, successHold());
  }, [moveOn]);
  useEffect(() => {
    if (!busy) return;
    startWorking(play);
    return () => stopWorking(play);
  }, [busy, play]);
  useEffect(() => () => {
    clearTimeout(timer.current);
    leaveWorking(play);
    const success = next.current;
    next.current = null;
    if (!success) return;
    setShowing(null);
    // The page under the button changed before it was done (a deal that is now won has no "Mark as Won").
    setTimeout(success.lost, 0);
  }, [play]);
  useEffect(() => {
    if (done === null) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!next.current) return false;
      moveOn();
      return true;
    });
    return () => back.remove();
  }, [done, moveOn]);

  /** Merged, the words make room for the sign. Worked out here: only worklets may be called while it moves. */
  const aside = (actionSlot(height) - actionPadding(height)) / 2;
  // Under the finger the droplet leans back towards the pill, and a neck forms between them.
  const shape = useDerivedValue(() => {
    const lean = press.get() * (1 - join.get()) * gap * 1.25;
    return actionShape(left.get(), right.get() + lean * 0.2, drop.get() - lean * 0.8, height);
  });
  const outline = useAnimatedProps(() => ({ d: shape.get() }));
  const glow = useAnimatedProps(() => ({ d: shape.get(), fillOpacity: light.get() * GLOW }));
  const body = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + swell.get() * 0.045 + press.get() * 0.012 }, { scaleY: 1 + swell.get() * 0.09 + press.get() * 0.025 }] }));
  const wordsAt = useAnimatedStyle(() => ({ transform: [{ translateX: (left.get() + right.get()) / 2 - width / 2 - join.get() * aside }] }));
  const signAt = useAnimatedStyle(() => ({ transform: [{ translateX: drop.get() - height / 2 - press.get() * (1 - join.get()) * gap - join.get() * 3 }] }));
  const checkLine = useAnimatedProps(() => ({ strokeDashoffset: CHECK * (1 - check.get()) }));
  const pressing = (on: boolean) => { if (!reduceMotion) press.set(withSpring(Number(on), SWELL)); };

  const off = disabled || merged;
  return (
    <Pressable
      ref={view}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      hitSlop={6}
      onPressIn={() => pressing(true)}
      onPressOut={() => pressing(false)}
      onPress={() => { setRan(false); openingFrom(view.current, onPress); }}
      onLayout={({ nativeEvent: { layout } }) => setWidth(Math.round(layout.width))}
      style={({ pressed }) => [{ height }, grow ? styles.grow : null, style, disabled && !merged ? styles.dim : null, pressed && reduceMotion ? styles.pressed : null]}
    >
      <Animated.View style={[styles.fill, body]}>
        {width ? (
          <Svg width={width + BLEED * 2} height={height + 2} viewBox={`${-BLEED} -1 ${width + BLEED * 2} ${height + 2}`} style={styles.glass} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Defs>
              <LinearGradient id="face" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={width} y2={height}>
                <Stop offset={0} stopColor={quiet ? colors.tint : face.start} stopOpacity={quiet ? 0.13 : 1} />
                <Stop offset={1} stopColor={quiet ? colors.tint : face.end} stopOpacity={quiet ? 0.17 : 1} />
              </LinearGradient>
              <LinearGradient id="sheen" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={height}>
                <Stop offset={0} stopColor="#FFFFFF" stopOpacity={0.16} />
                <Stop offset={0.42} stopColor="#FFFFFF" stopOpacity={0} />
              </LinearGradient>
              <LinearGradient id="rim" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={height}>
                <Stop offset={0} stopColor={line} stopOpacity={quiet ? 0.42 : 0.62} />
                <Stop offset={0.5} stopColor={line} stopOpacity={0.12} />
                <Stop offset={1} stopColor={line} stopOpacity={quiet ? 0.2 : 0.32} />
              </LinearGradient>
              <RadialGradient id="glow" gradientUnits="userSpaceOnUse" cx={width / 2} cy={height / 2} rx={width * 0.34} ry={height * 0.95}>
                <Stop offset={0} stopColor={face.glow} stopOpacity={0.9} />
                <Stop offset={1} stopColor={face.glow} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <AnimatedPath animatedProps={outline} fill="url(#face)" />
            <AnimatedPath animatedProps={outline} fill="url(#sheen)" />
            <AnimatedPath animatedProps={glow} fill="url(#glow)" />
            <AnimatedPath animatedProps={outline} fill="none" stroke="url(#rim)" strokeWidth={1.5} />
          </Svg>
        ) : null}
        <Animated.View style={[styles.words, wordsAt]} pointerEvents="none">
          {/* Wider than any button, so the words are measured at their full length. */}
          <View style={[styles.line, { transform: [{ scale: fit }] }]}>
            <View key={label} onLayout={({ nativeEvent: { layout } }) => setWords(Math.ceil(layout.width))}>
              {ran || merged ? <Letters text={label} color={ink} cap={TEXT_CAP[size]} still={reduceMotion} /> : <Text variant="headline" maxFontSizeMultiplier={TEXT_CAP[size]} style={{ color: ink }}>{label}</Text>}
            </View>
          </View>
        </Animated.View>
        <Animated.View style={[styles.sign, { width: height, height }, signAt]} pointerEvents="none">
          {state === "busy" ? <Spinner color={ink} size={icon + 1} still={reduceMotion} /> : state === "done" ? (
            <Svg width={icon + 5} height={icon + 5} viewBox="0 0 24 24">
              <AnimatedPath animatedProps={checkLine} d="M4.5 12.75l6 6 9-13.5" fill="none" stroke={ink} strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[CHECK, CHECK]} />
            </Svg>
          ) : <Glyph name={symbol} size={icon} color={ink} weight="bold" />}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/**
 * The words coming in one letter after another. Each keeps its own place, so nothing moves along the line.
 * They start unseen (`opacity: 0`): the animation begins one frame late, and the whole word flashed before it.
 */
function Letters({ text, color, cap, still }: { text: string; color: string; cap: number; still: boolean }) {
  if (still) return <Text variant="headline" maxFontSizeMultiplier={cap} style={{ color }}>{text}</Text>;
  return (
    <View style={styles.letters}>
      {Array.from(text, (letter, index) => (
        <Animated.View key={index} style={{ opacity: 0, animationName: LETTER_IN, animationDuration: LETTER.time, animationDelay: index * LETTER.gap, animationFillMode: "both", animationTimingFunction: "ease-out" }}>
          <Text variant="headline" maxFontSizeMultiplier={cap} style={{ color }}>{letter === " " ? "\u00A0" : letter}</Text>
        </Animated.View>
      ))}
    </View>
  );
}
const LETTER_IN = { from: { opacity: 0, transform: [{ translateY: 5 }, { scale: 0.8 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } } as const;

function Spinner({ color, size, still }: { color: string; size: number; still: boolean }) {
  if (still) return <ActivityIndicator color={color} />;
  return (
    <Animated.View style={TURNING}>
      <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M21 12a9 9 0 1 1-6.22-8.56" fill="none" stroke={color} strokeWidth={2.75} strokeLinecap="round" /></Svg>
    </Animated.View>
  );
}
const TURNING = {
  animationName: { from: { transform: [{ rotate: "0deg" }] }, to: { transform: [{ rotate: "360deg" }] } },
  animationDuration: 800, animationIterationCount: "infinite", animationTimingFunction: "linear",
} as const;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1 },
  glass: { position: "absolute", left: -BLEED, top: -1 },
  words: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  line: { width: 1200, alignItems: "center" },
  letters: { flexDirection: "row", alignItems: "center" },
  sign: { position: "absolute", left: 0, top: 0, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
