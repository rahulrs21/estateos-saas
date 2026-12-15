import type { MobileDashboardRange } from "@estateos/shared/mobile";
import { Image } from "expo-image";
import { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { PressableScale } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { HERO_BAND } from "@/design/brand";
import { Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";

import { RANGE_LABELS } from "./ranges";

/** The web dashboard's greeting photos (src/modules/dashboard/assets/banner), bundled with the app. */
const PHOTOS = [
  require("../../../assets/images/banner/palm-villas-skyline.jpg"),
  require("../../../assets/images/banner/villa-white-pool.jpg"),
  require("../../../assets/images/banner/villa-modern-pool.jpg"),
  require("../../../assets/images/banner/villa-palms.jpg"),
];

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" });

/** One of the web's photos per day (Dubai calendar), so the banner varies without moving. */
export function photoOfTheDay(now = new Date()) {
  const day = Math.floor((now.getTime() + 4 * 3_600_000) / 86_400_000);
  return day % PHOTOS.length;
}

/**
 * The dashboard's greeting, as on the web: a UAE home under a deep teal veil, the greeting, today's
 * date and the period. Still: this screen opens many times a day, so the photo changes daily
 * rather than cycling. `top` holds the title, bell and account; `topInset` clears the status bar.
 */
export function HeroBanner({ greeting, range, onPressRange, top, topInset }: {
  greeting: string;
  range: MobileDashboardRange;
  onPressRange: () => void;
  top: ReactNode;
  topInset: number;
}) {
  const photo = photoOfTheDay();

  return (
    <View className="overflow-hidden rounded-b-[32px]" style={{ paddingTop: topInset }}>
      <Image source={PHOTOS[photo]} contentFit="cover" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
      <Gradient colors={[`${HERO_BAND[0]}66`, `${HERO_BAND[1]}b3`, `${HERO_BAND[0]}f2`]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />

      <View className="gap-5 px-4 pb-6 pt-3">
        {top}
        <View className="gap-2">
          <Text className="text-3xl font-extrabold tracking-tight text-white" accessibilityRole="header">{greeting} 👋</Text>
          <Text className="text-base leading-6 text-white/90">Here&apos;s what&apos;s happening with your real estate business today.</Text>
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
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
        </View>
      </View>
    </View>
  );
}
