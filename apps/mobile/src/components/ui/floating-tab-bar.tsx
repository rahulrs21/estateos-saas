import { LinearGradient } from "expo-linear-gradient";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, {
  Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors, useScheme } from "@/theme";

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

/** Springs for the lens: quick to arrive, a soft settle, never a wobble you wait for. */
const LENS_SPRING = { damping: 20, stiffness: 260, mass: 0.9 } as const;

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
  const lens = useAnimatedStyle(() => ({ transform: [{ translateX: lensX.get() }, { scaleX: stretch.get() }] }));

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

  // Liquid feel: the glass gives a little under the finger (wider, flatter) and springs back on release.
  const squish = useSharedValue(0);
  const squeeze = () => { if (!reduceMotion) squish.set(withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) })); };
  const release = () => { squish.set(withSpring(0, { damping: 9, stiffness: 260, mass: 0.8 })); };
  const squishStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + squish.get() * 0.025 }, { scaleY: 1 - squish.get() * 0.05 }] }));

  return (
    <>
      {/* The scroll-edge fade, as on iOS: content softens toward the bottom edge behind the bar. */}
      <Animated.View pointerEvents="none" style={[styles.fade, { height: BAR_HEIGHT + GAP_BELOW + insets.bottom + 28 }, fadeStyle]}>
        <LinearGradient colors={[`${colors.groupedBackground}00`, `${colors.groupedBackground}B3`, colors.groupedBackground]} locations={[0, 0.6, 1]} style={styles.fill} />
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + GAP_BELOW }, slide]}>
        <Animated.View
          accessibilityRole="tablist"
          style={[
            styles.bar,
            // Without native blur the pane is frosted and nearly opaque; with it, the blur is the glass.
            { backgroundColor: glass ? "transparent" : dark ? "rgba(38,40,42,0.93)" : "rgba(250,252,251,0.93)", borderColor: dark ? "rgba(255,255,255,0.16)" : "rgba(15,40,34,0.10)" },
            squishStyle,
          ]}
        >
          {glass && androidBlur && blurTarget ? (
            <>
              {/* Liquid Glass: a light blur keeps the colours behind vivid, with only a whisper of tint. */}
              <androidBlur.BlurView
                key={attach}
                blurTarget={blurTarget}
                blurMethod="dimezisBlurViewSdk31Plus"
                intensity={dark ? 45 : 40}
                blurReductionFactor={3}
                tint={dark ? "dark" : "light"}
                style={styles.layer}
              />
              <View pointerEvents="none" style={[styles.layer, { backgroundColor: dark ? "rgba(20,22,24,0.22)" : "rgba(255,255,255,0.28)" }]} />
            </>
          ) : null}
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
          <View style={styles.row} onLayout={onLayout}>
            {slot ? (
              <Animated.View pointerEvents="none" style={[styles.lensBox, { width: slot }, lens]}>
                {/* The lens: a clear glass droplet over the selected tab, lit on top, with a faint brand tint. */}
                <View style={[styles.lens, { backgroundColor: dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.6)", borderColor: dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.95)" }]}>
                  <LinearGradient
                    colors={[dark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.8)", colors.tintFill]}
                    locations={[0, 1]}
                    style={styles.lensFill}
                  />
                </View>
              </Animated.View>
            ) : null}
            {tabs.map((tab, index) => (
              <TabButton key={tab.key} tab={tab} active={index === selected} onPress={() => onSelect(index)} onPressIn={squeeze} onPressOut={release} />
            ))}
          </View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

function TabButton({ tab, active, onPress, onPressIn, onPressOut }: { tab: FloatingTab; active: boolean; onPress: () => void; onPressIn: () => void; onPressOut: () => void }) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(1);
  useEffect(() => {
    if (!active || reduceMotion) return;
    pop.set(withSequence(withTiming(1.16, { duration: 120, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 12, stiffness: 300 })));
  }, [active, reduceMotion, pop]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const color = active ? colors.tint : colors.label;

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
        <Glyph name={active ? tab.iconSelected : tab.icon} size={23} color={color} weight={active ? "semibold" : "regular"} />
        {tab.badge ? (
          <View style={[styles.badge, { backgroundColor: colors.badge }]}>
            <Text style={styles.badgeText} numberOfLines={1}>{tab.badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Text variant="tabLabel" weight={active ? "700" : "600"} style={{ color }} numberOfLines={1}>{tab.label}</Text>
    </Pressable>
  );
}

const RADIUS = BAR_HEIGHT / 2;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0 },
  wrap: { position: "absolute", left: 16, right: 16 },
  // No elevation: on Android an elevated translucent view shows its own shadow through the glass.
  bar: { height: BAR_HEIGHT, borderRadius: RADIUS, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 6, overflow: "hidden" },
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
