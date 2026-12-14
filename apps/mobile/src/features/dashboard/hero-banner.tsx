import type { MobileDashboardRange } from "@estateos/shared/mobile";
import { Image } from "expo-image";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { cancelAnimation, Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming } from "react-native-reanimated";

import "@/lib/nativewind-interop";
import { PressableScale } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { HERO_BAND } from "@/design/brand";
import { Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";
import { SPRING } from "@/lib/motion";

import { RANGE_LABELS } from "./ranges";

/** The web dashboard's greeting photos (src/modules/dashboard/assets/banner), bundled with the app. */
const PHOTOS = [
  require("../../../assets/images/banner/palm-villas-skyline.jpg"),
  require("../../../assets/images/banner/villa-white-pool.jpg"),
  require("../../../assets/images/banner/villa-modern-pool.jpg"),
  require("../../../assets/images/banner/villa-palms.jpg"),
];
const SLIDE_MS = 6000;

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" });

/**
 * The dashboard's greeting, as on the web: a slideshow of UAE homes under a deep teal veil, the
 * greeting, today's date and the period. The photos cross-fade and drift slowly (still with
 * Reduce Motion); `top` holds the bell and account, `topInset` clears the status bar.
 */
export function HeroBanner({ greeting, range, onPressRange, top, topInset }: {
  greeting: string;
  range: MobileDashboardRange;
  onPressRange: () => void;
  top: ReactNode;
  topInset: number;
}) {
  const reduceMotion = useReducedMotion();
  const [photo, setPhoto] = useState(0);
  const drift = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => setPhoto(current => (current + 1) % PHOTOS.length), SLIDE_MS);
    drift.set(withRepeat(withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => { clearInterval(timer); cancelAnimation(drift); };
  }, [reduceMotion, drift]);

  const kenBurns = useAnimatedStyle(() => ({ transform: [{ scale: 1.04 + drift.get() * 0.08 }, { translateX: (drift.get() - 0.5) * 16 }] }));
  const rise = (order: number) => (reduceMotion ? undefined : FadeInDown.delay(120 + order * 90).springify().damping(SPRING.damping).stiffness(SPRING.stiffness));

  return (
    <View className="overflow-hidden rounded-b-[32px]" style={{ paddingTop: topInset }}>
      <Animated.View style={[StyleSheet.absoluteFill, kenBurns]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Image source={PHOTOS[photo]} contentFit="cover" transition={{ duration: 900, effect: "cross-dissolve" }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Gradient colors={[`${HERO_BAND[0]}66`, `${HERO_BAND[1]}b3`, `${HERO_BAND[0]}f2`]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />

      <View className="gap-5 px-4 pb-6 pt-3">
        {top}
        <View className="gap-2">
          <Animated.View entering={rise(0)}>
            <Text className="text-3xl font-extrabold tracking-tight text-white" accessibilityRole="header">{greeting} 👋</Text>
          </Animated.View>
          <Animated.View entering={rise(1)}>
            <Text className="text-base leading-6 text-white/90">Here&apos;s what&apos;s happening with your real estate business today.</Text>
          </Animated.View>
        </View>
        <Animated.View entering={rise(2)} className="flex-row flex-wrap items-center gap-2">
          <View className="flex-row items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-2" accessible accessibilityLabel={`Today, ${DAY.format(new Date())}`}>
            <Icon name="calendar" size={14} color="#ffffff" />
            <Text className="text-sm font-semibold text-white">{DAY.format(new Date())}</Text>
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Period: ${RANGE_LABELS[range].long}`}
            accessibilityHint="Changes the period"
            onPress={onPressRange}
            className="flex-row items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-2"
          >
            <Text className="text-sm font-semibold text-white">{RANGE_LABELS[range].long}</Text>
            <Icon name="chevronDown" size={13} color="#ffffff" />
          </PressableScale>
        </Animated.View>
        <View className="flex-row justify-end gap-1.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {PHOTOS.map((_, index) => <Dot key={index} active={index === photo} />)}
        </View>
      </View>
    </View>
  );
}

/** A page dot that stretches when its photo shows (a transform, so it stays on the UI thread). */
function Dot({ active }: { active: boolean }) {
  const grow = useSharedValue(active ? 1 : 0);
  useEffect(() => { grow.set(withSpring(active ? 1 : 0, SPRING)); }, [active, grow]);
  const style = useAnimatedStyle(() => ({ opacity: 0.5 + grow.get() * 0.5, transform: [{ scaleX: 0.34 + grow.get() * 0.66 }] }));
  return <Animated.View className="h-1.5 w-[18px] rounded-full bg-white" style={[{ transformOrigin: "right" }, style]} />;
}
