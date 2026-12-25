import { LinearGradient } from "expo-linear-gradient";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useColors, useGlass, useScheme } from "@/theme";
import { glassBar } from "@/theme/tokens";

import { androidBlur, type GlassTargetRef } from "./glass-target";
import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";

/*
 * The floating tab bar (Android), after Apple's iOS 26 Liquid Glass (and rdev/liquid-glass-react's
 * recipe, rebuilt natively): the active screen really blurred behind a light tint (GlassTarget),
 * edge light as if refracted by thick glass, a specular glint, a bright rim, a clear glass lens
 * that springs to the selected tab, and an elastic give under the finger. The selected icon fills
 * and pops. Like Apple's, it tucks away while you scroll down into the content and comes back when
 * you scroll up, near the top and on a tab switch, and it stays out of the keyboard's way. Builds
 * without native blur get a frosted, nearly opaque pane instead. On iPhone the system bar is kept:
 * iOS 26 draws it as real Liquid Glass and minimizes it on scroll itself.
 *
 * With Liquid Glass on (Account), the bar goes further: clear at its rim, the page visible around
 * it, and the lens can be dragged. It lifts out of the bar, enlarges what it passes over, and
 * opens the tab it is let go on.
 */

export interface FloatingTab {
  key: string;
  label: string;
  icon: SymbolName;
  iconSelected: SymbolName;
  badge?: string | null;
}

/** Whether this platform uses the floating bar (instead of the system tab bar). */
export const USES_FLOATING_TAB_BAR = Platform.OS === "android";

const BAR_HEIGHT = 64;
const GAP_BELOW = 10;

/* Scroll-away: 1 while the bar is tucked away for scrolling, 0 while it shows. */
const ScrollAway = createContext<SharedValue<number> | null>(null);

export function TabBarScrollProvider({ children }: { children: ReactNode }) {
  const away = useSharedValue(0);
  return <ScrollAway.Provider value={away}>{children}</ScrollAway.Provider>;
}

/** Bottom space a tab screen leaves so its last content and pinned bars sit above the floating bar. */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return USES_FLOATING_TAB_BAR ? BAR_HEIGHT + GAP_BELOW + insets.bottom + 8 : 0;
}

/** Pixels of scrolling in one direction before the bar reacts, so small jitters never flick it. */
const SCROLL_SLOP = 8;
/** Near the top the bar always shows. */
const TOP_ZONE = 40;

export interface ScrollTrack { y: number; anchor: number; hidden: boolean }

/**
 * One scroll position in, whether the bar should now hide (true), show (false) or stay (null).
 * Scrolling down into the content by more than the slop since the last turn of direction hides it;
 * scrolling back up by more than the slop, or being near the top, shows it. The bounce past either
 * end is ignored. Updates the track in place.
 */
export function scrollStep(track: ScrollTrack, y: number, maxY: number): boolean | null {
  if (y < 0 || y > maxY) return null;
  let wanted: boolean | null = null;
  if (y < TOP_ZONE) {
    track.anchor = y;
    wanted = false;
  } else {
    // Measure from the last turn of direction, so only a deliberate scroll counts.
    if ((y - track.y) * (track.y - track.anchor) < 0) track.anchor = track.y;
    if (y - track.anchor > SCROLL_SLOP) wanted = true;
    else if (track.anchor - y > SCROLL_SLOP) wanted = false;
  }
  track.y = y;
  if (wanted === null || wanted === track.hidden) return null;
  track.hidden = wanted;
  return wanted;
}

/**
 * The onScroll for a tab screen's main list: scrolling down into the content tucks the bar away,
 * scrolling back up (or reaching the top) brings it back. Undefined where there is no floating bar.
 */
export function useTabBarScroll(): ((event: NativeSyntheticEvent<NativeScrollEvent>) => void) | undefined {
  const away = useContext(ScrollAway);
  const track = useRef<ScrollTrack>({ y: 0, anchor: 0, hidden: false });
  return useMemo(() => {
    if (!away || !USES_FLOATING_TAB_BAR) return undefined;
    return event => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const hidden = scrollStep(track.current, contentOffset.y, contentSize.height - layoutMeasurement.height);
      if (hidden === null) return;
      away.set(withTiming(hidden ? 1 : 0, { duration: hidden ? 240 : 280, easing: hidden ? Easing.in(Easing.cubic) : Easing.out(Easing.cubic) }));
    };
  }, [away]);
}

/** Brings the bar back for a view that does not scroll (the Inventory map), where nothing else would. */
export function useShowTabBar() {
  const away = useContext(ScrollAway);
  useEffect(() => { away?.set(withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) })); }, [away]);
}

/** Springs for the lens: quick to arrive, a soft settle, never a wobble you wait for. */
const LENS_SPRING = { damping: 20, stiffness: 260, mass: 0.9 } as const;

/** Where the lens comes to rest when let go: the tab nearest to where its speed was carrying it. */
export function tabAt(x: number, velocity: number, slot: number, count: number): number {
  "worklet";
  if (slot <= 0) return 0;
  // Apple's scroll deceleration, at its snappier rate.
  const landing = x + ((velocity / 1000) * 0.99) / (1 - 0.99);
  return Math.max(0, Math.min(count - 1, Math.round(landing / slot)));
}

/** The lens stays on the bar: past either end it follows the finger less and less. */
export function heldBack(x: number, max: number): number {
  "worklet";
  const over = x < 0 ? x : x > max ? x - max : 0;
  if (over === 0) return x;
  const give = (over * 40 * 0.55) / (40 + 0.55 * Math.abs(over));
  return (x < 0 ? 0 : max) + give;
}

const FOLLOW_SPRING = { damping: 34, stiffness: 520, mass: 0.6 } as const;

export function FloatingTabBar({ tabs, selected, onSelect, blurTarget }: {
  tabs: readonly FloatingTab[];
  selected: number;
  onSelect: (index: number) => void;
  /** The active tab screen's GlassTarget, which the glass blurs (Android builds with native blur). */
  blurTarget?: GlassTargetRef;
}) {
  // Re-attach the blur a moment after the target changes: a tab opened for the first time mounts its target only then.
  const [attach, setAttach] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setAttach(count => count + 1), 150);
    return () => clearTimeout(timer);
  }, [blurTarget]);
  const colors = useColors();
  const dark = useScheme() === "dark";
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const slot = width / tabs.length;

  // The lens: its position, and a brief stretch while it moves.
  const lensX = useSharedValue(0);
  const stretch = useSharedValue(1);
  useEffect(() => {
    if (!slot) return;
    const target = selected * slot;
    if (reduceMotion) { lensX.set(target); return; }
    lensX.set(withSpring(target, LENS_SPRING));
    stretch.set(withSequence(withTiming(1.22, { duration: 110, easing: Easing.out(Easing.quad) }), withSpring(1, LENS_SPRING)));
  }, [selected, slot, reduceMotion, lensX, stretch]);
  // 1 while a finger carries the lens: it swells past the bar's edges, as a drop lifted off the glass.
  const lift = useSharedValue(0);
  const lens = useAnimatedStyle(() => {
    const up = reduceMotion ? 0 : lift.get();
    return { transform: [{ translateX: lensX.get() }, { scaleX: stretch.get() * (1 + up * 0.12) }, { scaleY: 1 + up * 0.22 }] };
  });

  // Tucked away while scrolling down into content; always back on a tab switch.
  const scrolledAway = useContext(ScrollAway);
  useEffect(() => { scrolledAway?.set(withTiming(0, { duration: 200 })); }, [selected, scrolledAway]);

  // Away while typing, so it never sits on top of the keyboard.
  const typing = useSharedValue(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => typing.set(withTiming(1, { duration: 180 })));
    const hide = Keyboard.addListener("keyboardDidHide", () => typing.set(withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) })));
    return () => { show.remove(); hide.remove(); };
  }, [typing]);

  const travel = BAR_HEIGHT + GAP_BELOW + insets.bottom + 24;
  const slide = useAnimatedStyle(() => {
    const away = Math.max(typing.get(), reduceMotion ? 0 : (scrolledAway?.get() ?? 0));
    return { opacity: 1 - away, transform: [{ translateY: away * travel }, { scale: 1 - away * 0.06 }] };
  });
  const fadeStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.max(typing.get(), scrolledAway?.get() ?? 0) }));

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const glass = Boolean(androidBlur && blurTarget);
  const liquid = useGlass();
  const look = glassBar[dark ? "dark" : "light"];

  // Carrying the lens. The tab under it is shown as chosen on the way, and opens on release.
  const [under, setUnder] = useState<number | null>(null);
  const lastTab = tabs.length - 1;
  const grabbedAt = useSharedValue(0);
  const drag = Gesture.Pan()
    .enabled(liquid && slot > 0)
    .activeOffsetX([-10, 10])
    .failOffsetY([-28, 28])
    .onStart(event => {
      // Taken by the lens itself, it keeps its place under the finger; from anywhere else it comes to the finger.
      const onLens = event.x >= lensX.get() && event.x <= lensX.get() + slot;
      grabbedAt.set(onLens ? event.x - event.translationX - lensX.get() : slot / 2);
      lift.set(withSpring(1, LENS_SPRING));
    })
    .onUpdate(event => {
      lensX.set(withSpring(heldBack(event.x - grabbedAt.get(), lastTab * slot), FOLLOW_SPRING));
      if (!reduceMotion) stretch.set(withTiming(1 + Math.min(0.22, Math.abs(event.velocityX) / 7000), { duration: 80 }));
    })
    .onEnd(event => {
      const index = tabAt(event.x - grabbedAt.get(), event.velocityX, slot, lastTab + 1);
      lensX.set(reduceMotion ? index * slot : withSpring(index * slot, { ...LENS_SPRING, velocity: event.velocityX }));
      if (index !== selected) scheduleOnRN(onSelect, index);
    })
    .onFinalize((_event, finished) => {
      lift.set(withSpring(0, LENS_SPRING));
      stretch.set(withSpring(1, LENS_SPRING));
      if (!finished && slot) lensX.set(withSpring(selected * slot, LENS_SPRING));
    });
  useAnimatedReaction(
    () => (lift.get() > 0.5 && slot ? Math.max(0, Math.min(lastTab, Math.round(lensX.get() / slot))) : null),
    (now, before) => { if (now !== before) scheduleOnRN(setUnder, now); },
  );

  // Liquid feel: the glass gives a little under the finger (wider, flatter) and springs back on release.
  const squish = useSharedValue(0);
  const squeeze = () => { if (!reduceMotion) squish.set(withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) })); };
  const release = () => { squish.set(withSpring(0, { damping: 9, stiffness: 260, mass: 0.8 })); };
  const squishStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + squish.get() * 0.025 }, { scaleY: 1 - squish.get() * 0.05 }] }));

  return (
    <>
      {/* The scroll-edge fade, as on iOS: content softens toward the bottom edge behind the bar. */}
      <Animated.View pointerEvents="none" style={[styles.fade, { height: BAR_HEIGHT + GAP_BELOW + insets.bottom + 28 }, fadeStyle]}>
        <LinearGradient
          // Liquid Glass needs the page behind and around it, so there it only softens at the very bottom.
          colors={liquid
            ? [`${colors.groupedBackground}00`, `${colors.groupedBackground}26`, `${colors.groupedBackground}A6`]
            : [`${colors.groupedBackground}00`, `${colors.groupedBackground}B3`, colors.groupedBackground]}
          locations={[0, 0.6, 1]}
          style={styles.fill}
        />
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + GAP_BELOW }, slide]}>
        <Animated.View
          accessibilityRole="tablist"
          style={[
            styles.bar,
            liquid ? { boxShadow: look.shadow } : styles.clipped,
            // Without native blur the pane is frosted and nearly opaque; with it, the blur is the glass.
            { backgroundColor: glass ? "transparent" : dark ? "rgba(38,40,42,0.93)" : "rgba(250,252,251,0.93)", borderColor: dark ? "rgba(255,255,255,0.16)" : "rgba(15,40,34,0.10)" },
            squishStyle,
          ]}
        >
          {/* The body, clipped to the pill on its own so that a lifted lens can reach past it. */}
          <View pointerEvents="none" style={[styles.layer, styles.clipped]}>
          {glass && androidBlur && blurTarget ? (
            <>
              {/* Liquid Glass: a light blur keeps the colours behind vivid, with only a whisper of tint. */}
              <androidBlur.BlurView
                key={attach}
                blurTarget={blurTarget}
                blurMethod="dimezisBlurViewSdk31Plus"
                intensity={liquid ? 26 : dark ? 45 : 40}
                blurReductionFactor={3}
                tint={dark ? "dark" : "light"}
                style={styles.layer}
              />
              {liquid ? null : <View style={[styles.layer, { backgroundColor: dark ? "rgba(20,22,24,0.22)" : "rgba(255,255,255,0.28)" }]} />}
            </>
          ) : null}
          {liquid ? <LiquidBody dark={dark} /> : (
            <>
          {/* Edge light, as refracted by thick glass: bright along the top, a softer glow returning along the bottom. */}
          <LinearGradient
            pointerEvents="none"
            colors={dark
              ? ["rgba(255,255,255,0.20)", "rgba(255,255,255,0.03)", "rgba(255,255,255,0)", "rgba(255,255,255,0.07)"]
              : ["rgba(255,255,255,0.90)", "rgba(255,255,255,0.18)", "rgba(255,255,255,0)", "rgba(255,255,255,0.45)"]}
            locations={[0, 0.28, 0.7, 1]}
            style={styles.layer}
          />
          {/* A specular glint at the upper left, where the light catches the curve. */}
          <LinearGradient
            pointerEvents="none"
            colors={dark ? ["rgba(255,255,255,0.16)", "rgba(255,255,255,0)"] : ["rgba(255,255,255,0.7)", "rgba(255,255,255,0)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.35, y: 0.9 }}
            style={styles.layer}
          />
          {/* The rim: a hairline that is brightest on top, as glass edges are. */}
          <View pointerEvents="none" style={[styles.rim, { borderTopColor: dark ? "rgba(255,255,255,0.34)" : "rgba(255,255,255,1)" }]} />
            </>
          )}
          </View>
          <GestureDetector gesture={drag}>
          <View style={styles.row} onLayout={onLayout}>
            {slot ? (
              <Animated.View pointerEvents="none" style={[styles.lensBox, { width: slot }, lens]}>
                {/* The lens: a clear glass droplet over the selected tab, lit on top, with a faint brand tint. */}
                {liquid ? <LiquidLens dark={dark} /> : (
                <View style={[styles.lens, { backgroundColor: dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.6)", borderColor: dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.95)" }]}>
                  <LinearGradient
                    colors={[dark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.8)", colors.tintFill]}
                    locations={[0, 1]}
                    style={styles.lensFill}
                  />
                </View>
                )}
              </Animated.View>
            ) : null}
            {tabs.map((tab, index) => (
              <TabButton key={tab.key} tab={tab} active={index === selected} shown={index === (under ?? selected)} index={index} slot={slot} lensX={lensX} lift={lift} onPress={() => onSelect(index)} onPressIn={squeeze} onPressOut={release} />
            ))}
          </View>
          </GestureDetector>
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** The glass itself: caught colour, a veil that clears toward the rim, the thickness of the edge, and the rim. */
function LiquidBody({ dark }: { dark: boolean }) {
  const look = glassBar[dark ? "dark" : "light"];
  const clear = `${look.depth.slice(0, look.depth.lastIndexOf(","))},0)`;
  return (
    <>
      <LinearGradient colors={look.wash} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.layer} />
      <LinearGradient colors={[look.edge, look.veil, look.veil, look.edge]} locations={[0, 0.17, 0.83, 1]} style={styles.layer} />
      {/* The dark line just inside a thick edge, under the lit rim. */}
      <LinearGradient colors={[look.depth, clear, clear, look.depth]} locations={[0, 0.09, 0.88, 1]} style={styles.layer} />
      <View style={[styles.layer, styles.liquidRim, { borderTopColor: look.rim, borderLeftColor: look.rimLow, borderRightColor: look.rimLow, borderBottomColor: look.rimLow }]} />
    </>
  );
}

/** The drop over the chosen tab: clearer than the bar, lit along the top, with a glint. */
function LiquidLens({ dark }: { dark: boolean }) {
  const look = glassBar[dark ? "dark" : "light"];
  return (
    <View style={[styles.lens, styles.liquidLens, { backgroundColor: look.lens, borderColor: look.lensRim, boxShadow: dark ? "0px 3px 10px rgba(0,0,0,0.45)" : "0px 3px 10px rgba(8,60,50,0.20)" }]}>
      <LinearGradient
        colors={dark ? ["rgba(255,255,255,0.22)", "rgba(255,255,255,0)", "rgba(140,232,208,0.14)"] : ["rgba(255,255,255,0.95)", "rgba(255,255,255,0)", "rgba(64,214,176,0.24)"]}
        locations={[0, 0.45, 1]}
        style={[styles.lensFill, styles.lensRound]}
      />
    </View>
  );
}

function TabButton({ tab, active, shown, index, slot, lensX, lift, onPress, onPressIn, onPressOut }: {
  tab: FloatingTab; active: boolean;
  /** Drawn as chosen: the open tab, or the one a carried lens is over. */
  shown: boolean;
  index: number; slot: number; lensX: SharedValue<number>; lift: SharedValue<number>;
  onPress: () => void; onPressIn: () => void; onPressOut: () => void;
}) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(1);
  useEffect(() => {
    if (!active || reduceMotion) return;
    pop.set(withSequence(withTiming(1.16, { duration: 120, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 12, stiffness: 300 })));
  }, [active, reduceMotion, pop]);
  const iconStyle = useAnimatedStyle(() => {
    // Under a lifted lens the icon is enlarged, as glass would; more the closer the lens is.
    const near = slot && !reduceMotion ? Math.max(0, 1 - Math.abs(lensX.get() - index * slot) / slot) : 0;
    return { transform: [{ scale: pop.get() * (1 + near * lift.get() * 0.18) }] };
  });
  const color = shown ? colors.tint : colors.label;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} unread` : tab.label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      android_ripple={{ color: "transparent" }}
      style={styles.item}
    >
      <Animated.View style={iconStyle}>
        <Glyph name={shown ? tab.iconSelected : tab.icon} size={23} color={color} weight={shown ? "semibold" : "regular"} />
        {tab.badge ? (
          <View style={[styles.badge, { backgroundColor: colors.badge }]}>
            <Text variant="tabLabel" style={styles.badgeText} numberOfLines={1}>{tab.badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Text variant="tabLabel" weight={shown ? "700" : "600"} style={{ color }} numberOfLines={1}>{tab.label}</Text>
    </Pressable>
  );
}

const RADIUS = BAR_HEIGHT / 2;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0 },
  wrap: { position: "absolute", left: 16, right: 16 },
  // No elevation: on Android an elevated translucent view shows its own shadow through the glass.
  bar: { height: BAR_HEIGHT, borderRadius: RADIUS, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 6 },
  clipped: { overflow: "hidden" },
  liquidRim: { borderWidth: 1 },
  liquidLens: { borderWidth: 1, overflow: "visible" },
  lensRound: { borderRadius: 25 },
  layer: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: RADIUS },
  rim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: RADIUS, borderTopWidth: 1 },
  row: { flex: 1, flexDirection: "row" },
  lensBox: { position: "absolute", top: 6, bottom: 6, left: 0, paddingHorizontal: 3 },
  lens: { flex: 1, borderRadius: 26, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  lensFill: { flex: 1 },
  item: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  badge: { position: "absolute", top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#FFFFFF", fontSize: 11, lineHeight: 13, fontWeight: "700" },
});
