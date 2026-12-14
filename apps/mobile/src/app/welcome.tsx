import { radius, spacing } from "@estateos/shared/tokens";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/auth/session";
import { BrandMark } from "@/design/brand-mark";
import { Gradient } from "@/design/gradient";
import { Icon, type IconName } from "@/design/icon";
import { FloatingOrbs, PressScale, Reveal, Shine } from "@/design/motion";
import { Text } from "@/design/text";
import { LivePreview } from "@/features/welcome/live-preview";
import { appConfig } from "@/lib/app-config";

/**
 * The welcome screen: the app's version of the website's landing page (src/modules/marketing/
 * components/landing), shown on first launch and after signing out. The same headline, messages
 * and moving sky, in the app's own design. No sign-up here: companies join on the website or by
 * invitation.
 */

/** The hero's colours, the same in light and dark mode, like the website's own palette. */
const HERO = ["#032e27", "#05574a", "#0a7a64"] as const;
const GLOW = ["#2dd4bf", "#38bdf8", "#a7f3d0"] as const;
const MINT = "#b9f7df";
const HEADLINE = ["Your", "agency,", "connected."] as const;
const AUTO_ADVANCE_MS = 5000;

/** Four of the website's messages (tour, AI and security sections). */
export const WELCOME_CARDS: { icon: IconName; title: string; text: string }[] = [
  { icon: "megaphone", title: "Every enquiry, captured", text: "WhatsApp messages, Meta Lead Ads, website forms and email all become leads, with the source and campaign recorded." },
  { icon: "chat", title: "Every conversation in one inbox", text: "WhatsApp, Gmail and Outlook threads sit on the lead, with follow-ups beside them. Reply from anywhere." },
  { icon: "sparkles", title: "Talk to your CRM", text: "Ask the Copilot in plain language, by typing or by voice, and open the records it finds." },
  { icon: "lock", title: "Built for teams, safe by design", text: "Every request is checked against your company and role on the server. One agency never sees another's data." },
];

/** The website the app belongs to: the same server the app talks to. */
export function websiteUrl() {
  return `${new URL(appConfig().apiUrl).origin}/`;
}

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const { state } = useSession();
  const notice = state.status === "signedOut" ? state.notice : null;
  const [buttonWidth, setButtonWidth] = useState(0);

  return (
    <View style={styles.fill}>
      {focused ? <StatusBar style="light" /> : null}
      <Gradient colors={HERO} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
      <FloatingOrbs colors={GLOW} width={width} />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing[5], paddingBottom: insets.bottom + spacing[6] }]}>
        <Reveal order={0}>
          <View style={styles.brand} accessible accessibilityLabel="EstateOS">
            <BrandMark size={40} colors={["rgba(255,255,255,0.22)", "rgba(255,255,255,0.08)"]} />
            <Text variant="title3" weight="800" style={styles.white}>Estate<Text variant="title3" weight="800" style={{ color: MINT }}>OS</Text></Text>
          </View>
        </Reveal>

        <LivePreview />

        <View style={styles.hero}>
          <Reveal order={2}>
            <View style={styles.eyebrow}>
              <Text variant="footnote" weight="700" style={styles.white}>The real estate CRM for UAE agencies</Text>
            </View>
          </Reveal>
          {/* The words rise in one after another, as on the website; read as one heading. */}
          <View accessible accessibilityRole="header" accessibilityLabel={HEADLINE.join(" ")} style={styles.headline}>
            {HEADLINE.map((word, index) => (
              <Animated.View key={word} entering={reduceMotion ? undefined : FadeInDown.delay(250 + index * 130).springify().damping(15)}>
                <Text variant="largeTitle" style={[styles.headlineWord, { color: index === HEADLINE.length - 1 ? MINT : "#ffffff" }]}>{word}</Text>
              </Animated.View>
            ))}
          </View>
          <Reveal order={6}>
            <Text style={styles.lead}>
              Enquiries from WhatsApp, Meta and your website land in one place, reach the right agent automatically and move through a pipeline your whole team can see.
            </Text>
          </Reveal>
        </View>

        {notice ? (
          <View accessible accessibilityRole="alert" style={styles.notice}>
            <Icon name="warning" size={16} color="#ffffff" />
            <Text variant="footnote" style={[styles.white, styles.flex]}>{notice}</Text>
          </View>
        ) : null}

        <Reveal order={7}>
          <Highlights width={width} />
        </Reveal>

        <Animated.View entering={reduceMotion ? undefined : FadeIn.delay(700).duration(500)} style={styles.actions}>
          <PressScale
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            onPress={() => router.push("/sign-in")}
            onLayout={event => setButtonWidth(event.nativeEvent.layout.width)}
            style={styles.primary}
          >
            <Shine width={buttonWidth} height={56} />
            <Text variant="headline" weight="800" style={{ color: HERO[1] }}>Sign in</Text>
            <Icon name="chevronRight" size={16} color={HERO[1]} />
          </PressScale>
          <PressScale
            accessibilityRole="link"
            accessibilityLabel="Learn more about EstateOS"
            accessibilityHint="Opens the EstateOS website"
            onPress={() => { void WebBrowser.openBrowserAsync(websiteUrl()).catch(() => undefined); }}
            style={styles.secondary}
          >
            <Icon name="globe" size={16} color="#ffffff" />
            <Text variant="headline" weight="600" style={styles.white}>Learn more about EstateOS</Text>
          </PressScale>
          <Text variant="footnote" align="center" style={styles.footnote}>
            Agencies set up EstateOS on the website and invite their team. Use the email and password from your invitation.
          </Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/**
 * The website's messages as cards that ease in and out of focus as they scroll, and move on by
 * themselves every few seconds until the person swipes (never with Reduce Motion).
 */
function Highlights({ width }: { width: number }) {
  const reduceMotion = useReducedMotion();
  const cardWidth = Math.max(240, width - spacing[6] * 2);
  const step = cardWidth + spacing[3];
  const scrollX = useSharedValue(0);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const page = useRef(0);
  const [touched, setTouched] = useState(false);
  const onScroll = useAnimatedScrollHandler(event => { scrollX.set(event.contentOffset.x); });

  useEffect(() => {
    if (reduceMotion || touched) return;
    const timer = setInterval(() => {
      page.current = (page.current + 1) % WELCOME_CARDS.length;
      scroller.current?.scrollTo({ x: page.current * step, animated: true });
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [reduceMotion, touched, step, scroller]);

  return (
    <View>
      <Animated.ScrollView
        ref={scroller}
        horizontal
        decelerationRate="fast"
        snapToInterval={step}
        snapToAlignment="start"
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setTouched(true)}
        contentContainerStyle={styles.cards}
      >
        {WELCOME_CARDS.map((card, index) => (
          <HighlightCard key={card.title} card={card} index={index} width={cardWidth} step={step} scrollX={scrollX} />
        ))}
      </Animated.ScrollView>
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WELCOME_CARDS.map((card, index) => <Dot key={card.title} index={index} step={step} scrollX={scrollX} />)}
      </View>
    </View>
  );
}

function HighlightCard({ card, index, width, step, scrollX }: { card: (typeof WELCOME_CARDS)[number]; index: number; width: number; step: number; scrollX: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.get() / step - index);
    return {
      opacity: interpolate(distance, [0, 1], [1, 0.55], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(distance, [0, 1], [1, 0.93], Extrapolation.CLAMP) }],
    };
  });
  return (
    <Animated.View
      accessible
      accessibilityLabel={`${card.title}. ${card.text} ${index + 1} of ${WELCOME_CARDS.length}.`}
      style={[styles.card, { width }, style]}
    >
      <Gradient colors={["rgba(255,255,255,0.16)", "rgba(255,255,255,0.04)"]} style={StyleSheet.absoluteFill} />
      <View style={styles.cardIcon}><Icon name={card.icon} size={20} color={MINT} /></View>
      <Text variant="title3" weight="800" style={styles.white}>{card.title}</Text>
      <Text style={styles.cardText}>{card.text}</Text>
    </Animated.View>
  );
}

function Dot({ index, step, scrollX }: { index: number; step: number; scrollX: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.get() / step - index);
    return {
      width: interpolate(distance, [0, 1], [22, 6], Extrapolation.CLAMP),
      opacity: interpolate(distance, [0, 1], [1, 0.4], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: HERO[1] },
  flex: { flex: 1 },
  white: { color: "#ffffff" },
  content: { flexGrow: 1, gap: spacing[6] },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[6] },
  hero: { gap: spacing[4], paddingHorizontal: spacing[6] },
  eyebrow: { alignSelf: "flex-start", borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: spacing[3], paddingVertical: spacing[1] + 2 },
  headline: { flexDirection: "row", flexWrap: "wrap", columnGap: 12 },
  headlineWord: { fontSize: 46, lineHeight: 50, letterSpacing: -1.8, fontWeight: "800" },
  lead: { color: "rgba(255,255,255,0.92)", fontSize: 17, lineHeight: 25 },
  notice: { flexDirection: "row", alignItems: "center", gap: spacing[2], marginHorizontal: spacing[6], borderRadius: radius.lg, padding: spacing[3], backgroundColor: "rgba(0,0,0,0.25)" },
  cards: { gap: spacing[3], paddingHorizontal: spacing[6] },
  card: { gap: spacing[2], borderRadius: 26, borderCurve: "continuous", padding: spacing[5], overflow: "hidden", backgroundColor: "rgba(0,0,0,0.16)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.2)" },
  cardIcon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)", marginBottom: spacing[1] },
  cardText: { color: "rgba(255,255,255,0.92)", fontSize: 15, lineHeight: 22 },
  dots: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing[2], marginTop: spacing[4] },
  dot: { height: 6, borderRadius: 3, backgroundColor: "#ffffff" },
  actions: { gap: spacing[3], paddingHorizontal: spacing[6], marginTop: "auto" },
  primary: { minHeight: 56, borderRadius: 999, flexDirection: "row", gap: spacing[1], alignItems: "center", justifyContent: "center", backgroundColor: "#ffffff", overflow: "hidden", shadowColor: "#000000", shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  secondary: { minHeight: 52, borderRadius: 999, flexDirection: "row", gap: spacing[2], alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.45)", backgroundColor: "rgba(255,255,255,0.06)" },
  footnote: { color: "rgba(255,255,255,0.85)" },
});
