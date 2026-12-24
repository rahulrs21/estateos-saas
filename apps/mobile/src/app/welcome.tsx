import { LinearGradient } from "expo-linear-gradient";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  cancelAnimation, Easing, FadeIn, FadeInDown, FadeOutUp, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/auth/session";
import { AuroraBackground } from "@/components/ui/backgrounds/aurora-background";
import { CirclesBackground } from "@/components/ui/backgrounds/circles-background";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { BrandMark } from "@/components/ui/brand-mark";
import { appConfig } from "@/lib/app-config";
import { dayPart, type DayPart } from "@/lib/day-night";
import { DURATION, EASE_OUT } from "@/lib/motion";

/**
 * The welcome screen, shown on first launch and after signing out: the website's landing page
 * (src/modules/marketing/components/landing) as one screen, with Sign in pinned at the bottom.
 * By day it is light, with slowly turning rings behind the headline; by night it is dark, under
 * an aurora (the phone's clock decides, src/lib/day-night.ts). A live stack shows EstateOS at
 * work, the channels drift past below it, and Sign in catches a shine now and then. This is a rare
 * screen, so it may move; with Reduce Motion everything holds still. No sign-up here: companies
 * join on the website or by invitation.
 */

const HEADLINE = ["Your", "agency,", "connected."] as const;
const MINT = "#B9F7DF";

interface Look {
  background: readonly [string, string, ...string[]];
  ink: string;
  muted: string;
  brandWord: string;
  pillBg: string;
  pillText: string;
  cardBg: string;
  cardBorder: string;
  chipBg: string;
  chipText: string;
  /** Sign in: the fill, its text, and the round arrow on it. */
  primary: readonly [string, string];
  primaryText: string;
  arrowBg: string;
  arrowInk: string;
  link: string;
  statusBar: "light" | "dark";
}

const LOOKS: Record<DayPart, Look> = {
  day: {
    background: ["#F7FCFA", "#EAF6F1", "#DCF0E7"],
    ink: "#0B1F1A", muted: "#465B55", brandWord: "#087563",
    pillBg: "rgba(8,117,99,0.09)", pillText: "#065C4E",
    cardBg: "#FFFFFF", cardBorder: "rgba(8,117,99,0.14)",
    chipBg: "rgba(255,255,255,0.85)", chipText: "#065C4E",
    primary: ["#0A846D", "#05493D"], primaryText: "#FFFFFF", arrowBg: "#FFFFFF", arrowInk: "#05493D",
    link: "#087563", statusBar: "dark",
  },
  night: {
    background: ["#020B09", "#041C17", "#072B24"],
    ink: "#FFFFFF", muted: "rgba(255,255,255,0.76)", brandWord: MINT,
    pillBg: "rgba(255,255,255,0.08)", pillText: MINT,
    cardBg: "rgba(255,255,255,0.09)", cardBorder: "rgba(255,255,255,0.16)",
    chipBg: "rgba(255,255,255,0.07)", chipText: MINT,
    primary: ["#FFFFFF", "#E9F7F1"], primaryText: "#05493D", arrowBg: "#05493D", arrowInk: "#FFFFFF",
    link: "#FFFFFF", statusBar: "light",
  },
};

/** EstateOS at work, as a live stack of notifications (sample data, decorative). */
const LIVE: { symbol: SymbolName; tint: string; kicker: string; title: string; detail: string }[] = [
  { symbol: "message", tint: "#25D366", kicker: "New lead · WhatsApp", title: "Layla Al Mansoori", detail: "2BR in Dubai Marina · AED 2.4M" },
  { symbol: "people", tint: "#38BDF8", kicker: "Assigned · round robin", title: "Omar takes the lead", detail: "Replied in 2 minutes" },
  { symbol: "calendar", tint: "#A78BFA", kicker: "Viewing booked", title: "Thu, 6:30 PM", detail: "Marina Gate 2, unit 3104" },
  { symbol: "checkCircle", tint: "#F5B942", kicker: "Deal · Won", title: "AED 2,400,000", detail: "Commission ready" },
];

/** Where enquiries come from: they drift past under the stack. */
export const CHANNELS = ["WhatsApp", "Meta Lead Ads", "Website forms", "Gmail", "Outlook", "Property portals", "Voice AI", "Round robin"] as const;

/** The website the app belongs to: the same server the app talks to. */
export function websiteUrl() {
  return `${new URL(appConfig().apiUrl).origin}/`;
}

/** Day or night on the phone's clock, checked again every minute. */
function useDayPart(): DayPart {
  const [part, setPart] = useState<DayPart>(() => dayPart(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setPart(dayPart(new Date())), 60_000);
    return () => clearInterval(timer);
  }, []);
  return part;
}

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const { state } = useSession();
  const notice = state.status === "signedOut" ? state.notice : null;
  const part = useDayPart();
  const look = LOOKS[part];

  const words = useMemo(() => HEADLINE.map((_, index) => FadeInDown.duration(DURATION.enter + 120).easing(EASE_OUT).delay(120 + index * 90)), []);
  const later = useMemo(() => [380, 480, 560].map(delay => FadeIn.duration(DURATION.enter).easing(EASE_OUT).delay(delay)), []);
  const enter = <T,>(animation: T) => (reduceMotion ? undefined : animation);

  return (
    <View style={styles.fill}>
      {focused ? <StatusBar style={look.statusBar} /> : null}
      <LinearGradient colors={look.background} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />
      {part === "day"
        // The rings frame the top right and stay clear of the paragraph, so the copy reads cleanly.
        ? <CirclesBackground color="#087563" accent="#0FB58E" origin={{ x: 0.9, y: 0.17 }} rings={6} size={34} spacing={27} track={0.12} />
        : <AuroraBackground reach={0.5} />}

      <View style={[styles.top, { paddingTop: insets.top + 12 }]} accessible accessibilityLabel="EstateOS">
        <BrandMark size={34} colors={part === "day" ? ["#0A846D", "#05493D"] : ["rgba(255,255,255,0.22)", "rgba(255,255,255,0.08)"]} />
        <Text variant="headline" weight="800" style={{ color: look.ink }}>Estate<Text variant="headline" weight="800" style={{ color: look.brandWord }}>OS</Text></Text>
      </View>

      <ScrollView style={styles.fill} contentContainerStyle={styles.middle} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Animated.View entering={enter(later[0])} style={[styles.pill, { backgroundColor: look.pillBg }]}>
            <LiveDot />
            <Text variant="footnote" weight="700" style={{ color: look.pillText }}>The real estate CRM for UAE agencies</Text>
          </Animated.View>
          <View accessible accessibilityRole="header" accessibilityLabel={HEADLINE.join(" ")} style={styles.headline}>
            {HEADLINE.map((word, index) => (
              <Animated.View key={word} entering={enter(words[index])}>
                <Text style={[styles.headlineWord, { color: index === HEADLINE.length - 1 ? look.brandWord : look.ink }]}>{word}</Text>
              </Animated.View>
            ))}
          </View>
          <Animated.View entering={enter(later[0])}>
            <Text style={[styles.lead, { color: look.muted }]}>
              Leads from WhatsApp, Meta and your website, routed to the right agent and followed to the deal.
            </Text>
          </Animated.View>
        </View>

        <Animated.View entering={enter(later[1])}>
          <LiveStack look={look} />
        </Animated.View>

        {notice ? (
          <View accessible accessibilityRole="alert" style={styles.notice}>
            <Glyph name="warning" size={16} color="#FFFFFF" />
            <Text variant="footnote" style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <Animated.View entering={enter(later[2])}>
          <Marquee look={look} />
        </Animated.View>
      </ScrollView>

      <Animated.View entering={enter(later[2])} style={[styles.actions, { paddingBottom: insets.bottom + 10 }]}>
        <PressScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Sign in" onPress={() => router.push("/sign-in")} style={styles.primaryShadow}>
          <LinearGradient colors={look.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.primary}>
            <Shine />
            <Text variant="headline" weight="700" style={{ color: look.primaryText }}>Sign in</Text>
            <View style={[styles.primaryArrow, { backgroundColor: look.arrowBg }]}>
              <Glyph name="arrowRight" size={15} color={look.arrowInk} weight="bold" />
            </View>
          </LinearGradient>
        </PressScale>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Learn more about EstateOS"
          accessibilityHint="Opens the EstateOS website"
          hitSlop={6}
          onPress={() => { void WebBrowser.openBrowserAsync(websiteUrl()).catch(() => undefined); }}
          style={({ pressed }) => [styles.link, pressed ? styles.pressed : null]}
        >
          <Text variant="subhead" weight="600" style={{ color: look.link }}>Learn more about EstateOS</Text>
        </Pressable>
        <Text variant="caption" style={[styles.footnote, { color: look.muted }]}>
          Your agency sets up EstateOS on the website and invites you. Sign in with the email from your invitation.
        </Text>
      </Animated.View>
    </View>
  );
}

/** A small green dot that breathes, as on a live feed. */
function LiveDot() {
  const reduceMotion = useReducedMotion();
  const glow = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    glow.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(glow);
  }, [reduceMotion, glow]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - glow.get()), transform: [{ scale: 1 + glow.get() * 1.4 }] }));
  return (
    <View style={styles.dotBox}>
      <Animated.View style={[styles.dotHalo, halo]} />
      <View style={styles.dot} />
    </View>
  );
}

/**
 * The live stack: one notification at a time on two faint cards, a new one rising in every 3.4 s
 * as the last lifts away. Sample data, decorative: hidden from screen readers.
 */
function LiveStack({ look }: { look: Look }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => setIndex(current => (current + 1) % LIVE.length), 3400);
    return () => clearInterval(timer);
  }, [reduceMotion]);
  const item = LIVE[index] ?? LIVE[0]!;
  const card = { backgroundColor: look.cardBg, borderColor: look.cardBorder };

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.stack}>
      <View style={[styles.ghost, styles.ghostBack, card]} />
      <View style={[styles.ghost, styles.ghostMiddle, card]} />
      <Animated.View
        key={index}
        entering={reduceMotion ? undefined : FadeInDown.duration(420).easing(EASE_OUT)}
        exiting={reduceMotion ? undefined : FadeOutUp.duration(240).easing(Easing.in(Easing.quad))}
        style={[styles.live, card]}
      >
        <View style={[styles.liveIcon, { backgroundColor: `${item.tint}24` }]}><Glyph name={item.symbol} size={20} color={item.tint} /></View>
        <View style={styles.flex}>
          <Text variant="caption" weight="600" maxFontSizeMultiplier={1.2} style={{ color: look.muted }} numberOfLines={1}>{`${item.kicker} · now`}</Text>
          <Text variant="headline" weight="700" maxFontSizeMultiplier={1.2} style={{ color: look.ink }} numberOfLines={1}>{item.title}</Text>
          <Text variant="footnote" maxFontSizeMultiplier={1.2} style={{ color: look.muted }} numberOfLines={1}>{item.detail}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

/** The channels drifting past, endlessly (two copies side by side). Decorative. */
function Marquee({ look }: { look: Look }) {
  const reduceMotion = useReducedMotion();
  const [setWidth, setSetWidth] = useState(0);
  const offset = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion || !setWidth) return;
    offset.set(0);
    offset.set(withRepeat(withTiming(-setWidth, { duration: setWidth * 38, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(offset);
  }, [reduceMotion, setWidth, offset]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  const onLayout = (event: LayoutChangeEvent) => setSetWidth(event.nativeEvent.layout.width);

  const chips = (copy: number) => (
    <View style={styles.chips} onLayout={copy === 0 ? onLayout : undefined}>
      {CHANNELS.map(channel => (
        <View key={channel} style={[styles.chip, { backgroundColor: look.chipBg, borderColor: look.cardBorder }]}>
          <Text variant="footnote" weight="600" style={{ color: look.chipText }}>{channel}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View accessible accessibilityLabel={`Works with ${CHANNELS.join(", ")}`} style={styles.marquee}>
      <Animated.View style={[styles.marqueeRow, slide]} importantForAccessibility="no-hide-descendants">
        {chips(0)}
        {chips(1)}
      </Animated.View>
    </View>
  );
}

/** A soft band of light that sweeps across Sign in every few seconds. */
function Shine() {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion || !width) return;
    sweep.set(withRepeat(withDelay(2800, withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) })), -1, false));
    return () => cancelAnimation(sweep);
  }, [reduceMotion, width, sweep]);
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: -90 + sweep.get() * (width + 180) }, { skewX: "-20deg" }] }));
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.shine, band]}>
        <LinearGradient colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.45)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 24, paddingBottom: 8 },
  // Spare height is shared out between the blocks, so tall phones get no hole above Sign in.
  middle: { flexGrow: 1, justifyContent: "space-evenly", gap: 20, paddingVertical: 12 },
  hero: { gap: 14, paddingHorizontal: 24 },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  dotBox: { width: 8, height: 8, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#22C55E" },
  dotHalo: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: "#22C55E" },
  headline: { flexDirection: "row", flexWrap: "wrap", columnGap: 10 },
  headlineWord: { fontSize: 42, lineHeight: 46, letterSpacing: -1.3, fontWeight: "800" },
  lead: { fontSize: 16, lineHeight: 23, maxWidth: 340 },
  stack: { height: 104, marginHorizontal: 24 },
  ghost: { position: "absolute", left: 0, right: 0, height: 84, borderRadius: 22, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth },
  ghostBack: { top: 18, opacity: 0.35, transform: [{ scaleX: 0.88 }] },
  ghostMiddle: { top: 9, opacity: 0.6, transform: [{ scaleX: 0.94 }] },
  live: {
    position: "absolute", top: 0, left: 0, right: 0, height: 84, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14,
    borderRadius: 22, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#0B2A22", shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 4,
  },
  liveIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  notice: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 24, borderRadius: 14, padding: 12, backgroundColor: "rgba(0,0,0,0.55)" },
  noticeText: { flex: 1, color: "#FFFFFF" },
  marquee: { overflow: "hidden" },
  marqueeRow: { flexDirection: "row" },
  chips: { flexDirection: "row", gap: 8, paddingRight: 8 },
  chip: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 8 },
  actions: { gap: 8, paddingHorizontal: 24, paddingTop: 10 },
  primaryShadow: { borderRadius: 28, shadowColor: "#05493D", shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  primary: { minHeight: 56, borderRadius: 28, overflow: "hidden", flexDirection: "row", alignItems: "center", justifyContent: "center" },
  shine: { position: "absolute", top: -10, bottom: -10, width: 70 },
  primaryArrow: { position: "absolute", right: 8, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  footnote: { textAlign: "center" },
});
