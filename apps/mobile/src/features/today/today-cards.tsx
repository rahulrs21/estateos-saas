import type { MobileDashboard, MobileInventoryItem } from "@estateos/shared/mobile";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { FlatList, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { Monogram } from "@/components/ui/avatar";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { InventoryPhoto } from "@/features/inventory/inventory-parts";
import { priceOf } from "@/features/inventory/inventory-model";
import { barHeights } from "@/components/ui/stat-widget";
import { useLargeText } from "@/lib/text-scale";
import { cardEdge, useColors, useScheme } from "@/theme";
import { colors as palettes, radius, size, type ColorToken } from "@/theme/tokens";

import { CountUp } from "./count-up";
import { newLeadsWidget, outcomeCaptions } from "./today-model";

const DASH = "–";
const EMPTY_DAYS = Array.from({ length: 30 }, () => 0);

/** The soft shadow under rich cards in light mode; dark mode separates cards by colour alone. */
function useCardShadow() {
  const dark = useScheme() === "dark";
  return cardEdge(useColors(), dark ? null : {
    shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2,
  });
}

/** Avatar, "Good morning," and the name, then the bell and "+" as round buttons; white on the aurora band. */
export function TodayHeader({ greeting, name, initials, onAccount }: { greeting: string; name: string; initials: string | null; onAccount: () => void }) {
  const colors = useColors();
  return (
    <View style={styles.header}>
      <PressScale accessibilityRole="button" accessibilityLabel={`Account, ${name}`} onPress={onAccount}>
        <Monogram initials={initials} size={48} tone="brand" />
      </PressScale>
      <View style={styles.headerText}>
        <Text variant="subhead" style={styles.onAuroraMuted}>{`${greeting},`}</Text>
        <Text variant="title2" numberOfLines={1} accessibilityRole="header" style={styles.onAurora}>{name}</Text>
      </View>
      <PressScale accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} style={[styles.roundButton, styles.glassButton]}>
        <Glyph name="bellOutline" size={20} color="#FFFFFF" />
      </PressScale>
      <PressScale accessibilityRole="button" accessibilityLabel="New lead" onPress={() => router.push("/new-lead")} style={[styles.roundButton, { backgroundColor: colors.tint }]}>
        <Glyph name="plus" size={20} color={colors.onTint} weight="semibold" />
      </PressScale>
    </View>
  );
}

/** The search pill under the greeting: opens the one search across leads, contacts and properties. */
export function TodaySearch() {
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel="Search leads, contacts and properties"
      onPress={() => router.push("/search")}
      style={[styles.search, styles.glassButton]}
    >
      <Glyph name="search" size={17} color="#FFFFFF" weight="medium" />
      <Text variant="body" numberOfLines={1} style={[styles.shrink, styles.onAuroraMuted]}>Search leads, contacts, properties</Text>
    </PressScale>
  );
}

/**
 * New leads in the period on a glass panel over the aurora: the total counts up, the daily average,
 * and a bar per day that grows in from left to right when the figures arrive.
 */
export function HeroCard({ dashboard, live = true }: { dashboard: MobileDashboard | undefined; /** False without internet: the figures are then only the last ones. */ live?: boolean }) {
  const large = useLargeText();
  const reduceMotion = useReducedMotion();
  const leads = dashboard?.leads.status === "ok" ? dashboard.leads.data : null;
  const widget = leads ? newLeadsWidget(leads) : null;
  const values = widget?.daily ?? EMPTY_DAYS;
  const max = Math.max(0, ...values);
  const heights = barHeights(values, 56);
  const label = dashboard?.label ?? "Last 30 days";
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={["New leads", label, widget ? String(widget.total) : "loading", widget?.perDay].filter(Boolean).join(", ")}
      onPress={() => router.navigate("/leads")}
    >
      {/* Smoked glass: a dark base under the white sheen, so the figures stay crisp over the aurora. */}
      <LinearGradient colors={["rgba(255,255,255,0.10)", "rgba(255,255,255,0.03)"]} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={[styles.hero, styles.glassCard]}>
        <View style={styles.heroHead}>
          <Text variant="footnote" weight="600" style={[styles.shrink, styles.onAuroraMuted]}>{`New leads · ${label}`}</Text>
          {live ? (
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text variant="caption2" weight="700" style={styles.onAurora}>LIVE</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.heroValue}>
          {widget ? <CountUp value={widget.total} variant="statLarge" style={[styles.heroNumber, styles.onAurora]} /> : <Text variant="statLarge" style={[styles.heroNumber, styles.onAurora]}>{DASH}</Text>}
          {widget ? <Text variant="subhead" style={styles.onAuroraMuted}>{widget.perDay}</Text> : null}
        </View>
        <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {values.map((value, index) => (
            <Animated.View
              key={index}
              style={[
                styles.bar,
                // Each bar starts a little after the one before, so the chart draws in from the left.
                reduceMotion ? null : { ...BAR_TRANSITION, transitionDelay: index * 14 },
                { height: heights[index], backgroundColor: value <= 0 ? "rgba(255,255,255,0.16)" : value === max ? MINT : "rgba(185,247,223,0.55)" },
              ]}
            />
          ))}
        </View>
        {widget ? (
          <View style={styles.heroLabels} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {/* The dates sit under the ends of the chart; with large text only the middle one, the best day, fits. */}
            {widget.labels.map((text, index) => large && index !== 1 ? null : <Text key={index} variant="caption" style={styles.onAuroraMuted}>{text}</Text>)}
          </View>
        ) : null}
      </LinearGradient>
    </PressScale>
  );
}

/** Bars grow into their figures (childless, out of anyone else's layout). */
const BAR_TRANSITION = { transitionProperty: "height", transitionDuration: 520, transitionTimingFunction: "ease-out" } as const;
const MINT = "#B9F7DF";

interface Metric { label: string; value: string; caption: string | null; symbol: SymbolName; color: ColorToken }

/** "Pipeline overview": Won, Negotiating and Open on a soft mint card, with the period chip. */
export function OverviewCard({ dashboard, onPickRange }: { dashboard: MobileDashboard | undefined; onPickRange: () => void }) {
  const colors = useColors();
  const leads = dashboard?.leads.status === "ok" ? dashboard.leads.data : null;
  const pipeline = dashboard?.pipeline.status === "ok" ? dashboard.pipeline.data : null;
  const large = useLargeText();
  const captions = leads && pipeline ? outcomeCaptions(leads, pipeline.negotiation) : null;
  const metrics: Metric[] = [
    { label: "Won", value: leads ? String(leads.won) : DASH, caption: captions?.won ?? null, symbol: "checkCircle", color: "successText" },
    { label: "Negotiating", value: pipeline ? String(pipeline.negotiation) : DASH, caption: captions?.negotiating ?? null, symbol: "trendUp", color: "warningText" },
    { label: "Open", value: pipeline ? String(pipeline.openLeads) : DASH, caption: pipeline ? "in pipeline" : null, symbol: "target", color: "tint" },
  ];
  return (
    <LinearGradient colors={[colors.softStart, colors.softEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.overview, cardEdge(colors, null)]}>
      <View style={styles.overviewHead}>
        <Text variant="subhead" weight="600" accessibilityRole="header">Pipeline overview</Text>
        <PressScale accessibilityRole="button" accessibilityLabel={`Period, ${dashboard?.label ?? "Last 30 days"}`} accessibilityHint="Changes the period" onPress={onPickRange} style={[styles.chip, { backgroundColor: colors.surface }]}>
          <Text variant="caption" weight="600">{dashboard?.label ?? "Last 30 days"}</Text>
          <Glyph name="chevronDown" size={9} color={colors.secondaryLabel} weight="bold" />
        </PressScale>
      </View>
      <View style={large ? styles.metricsStacked : styles.metrics}>
        {metrics.map((metric, index) => (
          <PressScale
            key={metric.label}
            accessibilityRole="button"
            accessibilityLabel={[metric.label, metric.value, metric.caption].filter(Boolean).join(", ")}
            onPress={() => router.push("/pipeline")}
            style={large ? styles.metricRow : [styles.metric, index > 0 ? [styles.metricDivider, { borderLeftColor: colors.separator }] : null]}
          >
            <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>{metric.label}</Text>
            {/^\d+$/.test(metric.value)
              ? <CountUp value={Number(metric.value)} variant="statSmall" durationMs={800} style={[styles.metricValue, styles.metricBold, { color: colors.label }]} />
              : <Text variant="statSmall" style={styles.metricValue}>{metric.value}</Text>}
            <View style={styles.metricFoot}>
              <Text variant="caption" color="secondaryLabel" numberOfLines={1} style={styles.shrink}>{metric.caption ?? " "}</Text>
              <Glyph name={metric.symbol} size={14} color={colors[metric.color]} />
            </View>
          </PressScale>
        ))}
      </View>
    </LinearGradient>
  );
}

const QUICK: { label: string; symbol: SymbolName; href: "/new-lead" | "/agenda" | "/inventory" | "/ask-ai" }[] = [
  { label: "New Lead", symbol: "personAdd", href: "/new-lead" },
  { label: "Agenda", symbol: "calendarFill", href: "/agenda" },
  { label: "Inventory", symbol: "building", href: "/inventory" },
  { label: "Ask AI", symbol: "sparkles", href: "/ask-ai" },
];

/** Quick access: four round shortcuts on a white card, the first one filled. */
export function QuickAccess() {
  const colors = useColors();
  const shadow = useCardShadow();
  const large = useLargeText();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }, shadow]}>
      <Text variant="subhead" weight="600" accessibilityRole="header">Quick access</Text>
      <View style={[styles.quickRow, large ? styles.quickWrap : null]}>
        {QUICK.map((item, index) => (
          <PressScale key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => router.push(item.href)} style={[styles.quickItem, large ? styles.quickHalf : null]}>
            <View style={[styles.quickCircle, { backgroundColor: index === 0 ? colors.tint : colors.circleFill }]}>
              <Glyph name={item.symbol} size={22} color={index === 0 ? colors.onTint : colors.tint} />
            </View>
            <Text variant="caption" weight="500" numberOfLines={1}>{item.label}</Text>
          </PressScale>
        ))}
      </View>
    </View>
  );
}

/** A section title with an optional "See All" on the right. */
export function SectionTitle({ title, onSeeAll, seeAllLabel }: { title: string; onSeeAll?: () => void; seeAllLabel?: string }) {
  return (
    <View style={styles.sectionTitle}>
      <Text variant="title3" accessibilityRole="header" style={styles.shrink}>{title}</Text>
      {onSeeAll ? (
        <PressScale accessibilityRole="button" accessibilityLabel={seeAllLabel ?? `See all ${title}`} onPress={onSeeAll} style={styles.seeAll}>
          <Text variant="subhead" weight="600" color="tint">See All</Text>
        </PressScale>
      ) : null}
    </View>
  );
}

const CARD_WIDTH = 260;
const CARD_GAP = 12;

/** Available listings as photo cards that snap: the name and price over the photo, an arrow to open it. */
export function ListingsCarousel({ items }: { items: readonly MobileInventoryItem[] }) {
  const colors = useColors();
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={item => `${item.kind}:${item.id}`}
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD_WIDTH + CARD_GAP}
      decelerationRate="fast"
      contentContainerStyle={styles.carousel}
      renderItem={({ item }) => (
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={[item.name, priceOf(item), item.place].filter(Boolean).join(", ")}
          onPress={() => router.push({ pathname: "/property/[propertyId]", params: { propertyId: item.propertyId } })}
          style={styles.photoCard}
        >
          <InventoryPhoto mediaId={item.coverMediaId} width={CARD_WIDTH} height={190} radius={radius.photoCard} placeholder="Photo" />
          <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.62)"]} style={styles.photoShade} pointerEvents="none" />
          <View style={styles.photoText} pointerEvents="none">
            <View style={styles.shrink}>
              <Text variant="headline" numberOfLines={1} style={styles.onPhoto}>{item.name}</Text>
              <Text variant="footnote" numberOfLines={1} style={styles.onPhotoMuted}>{[priceOf(item), item.place].filter(Boolean).join(" · ")}</Text>
            </View>
            <View style={[styles.photoArrow, { backgroundColor: "#FFFFFF" }]}>
              <Glyph name="arrowRight" size={15} color={colors.heroEnd} weight="semibold" />
            </View>
          </View>
        </PressScale>
      )}
    />
  );
}

/** Ask EstateOS AI: a soft banner that opens the Ask AI tab. */
export function AskAiBanner() {
  const colors = useColors();
  return (
    <PressScale accessibilityRole="button" accessibilityLabel="Ask EstateOS AI, answers from your CRM" onPress={() => router.navigate("/ask-ai")}>
      <LinearGradient colors={[colors.softStart, colors.softEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.banner, cardEdge(colors, null)]}>
        <View style={[styles.bannerIcon, { backgroundColor: colors.tint }]}><Glyph name="sparkles" size={20} color={colors.onTint} /></View>
        <View style={styles.shrink}>
          <Text variant="subhead" weight="600">Ask EstateOS AI</Text>
          <Text variant="footnote" color="secondaryLabel">Answers from your CRM, in seconds</Text>
        </View>
        <View style={[styles.bannerArrow, { backgroundColor: colors.surface }]}><Glyph name="arrowRight" size={15} color={colors.tint} weight="semibold" /></View>
      </LinearGradient>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4 },
  headerText: { flex: 1, minWidth: 0 },
  roundButton: { width: size.touch, height: size.touch, borderRadius: size.touch / 2, alignItems: "center", justifyContent: "center" },
  hero: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 20, gap: 10, overflow: "hidden" },
  // A glass panel on the aurora: a faint white sheet and a bright hairline rim.
  glassCard: { borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.22)", backgroundColor: "rgba(3,18,15,0.55)" },
  glassButton: { backgroundColor: "rgba(255,255,255,0.12)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.22)" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46, borderRadius: 23, paddingHorizontal: 16, paddingVertical: 6 },
  onAurora: { color: "#FFFFFF" },
  onAuroraMuted: { color: "rgba(255,255,255,0.86)" },
  heroHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.10)" },
  // The panel is dark in both modes, so the dot is always dark mode's green.
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palettes.dark.successText },
  heroValue: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 10 },
  heroNumber: { fontSize: 48, lineHeight: 54, fontWeight: "700", letterSpacing: -1.4 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 56 },
  bar: { flex: 1, borderRadius: 3 },
  heroLabels: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
  overview: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 18, gap: 14 },
  overviewHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.pill, paddingHorizontal: 12, minHeight: 32 },
  metrics: { flexDirection: "row" },
  metricsStacked: { gap: 14 },
  metricRow: { gap: 2 },
  metric: { flex: 1, minWidth: 0, paddingHorizontal: 10, gap: 2 },
  metricDivider: { borderLeftWidth: StyleSheet.hairlineWidth },
  metricValue: { fontSize: 28, lineHeight: 34 },
  metricBold: { fontWeight: "700" },
  metricFoot: { flexDirection: "row", alignItems: "center", gap: 6 },
  card: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 18, gap: 16 },
  quickRow: { flexDirection: "row", justifyContent: "space-between" },
  // Two by two with large text: four names do not fit beside each other.
  quickWrap: { flexWrap: "wrap", rowGap: 18 },
  quickHalf: { width: "50%" },
  quickItem: { alignItems: "center", gap: 8, minWidth: 64 },
  quickCircle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  sectionTitle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 4 },
  seeAll: { minHeight: size.touch, justifyContent: "center" },
  carousel: { gap: CARD_GAP, paddingHorizontal: 16 },
  photoCard: { width: CARD_WIDTH, height: 190, borderRadius: radius.photoCard, overflow: "hidden" },
  photoShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 110 },
  photoText: { position: "absolute", left: 14, right: 14, bottom: 14, flexDirection: "row", alignItems: "flex-end", gap: 10 },
  onPhoto: { color: "#FFFFFF" },
  onPhotoMuted: { color: "rgba(255,255,255,0.85)" },
  photoArrow: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  banner: { borderRadius: radius.photoCard, borderCurve: "continuous", padding: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  bannerIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  bannerArrow: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginLeft: "auto" },
  shrink: { flex: 1, minWidth: 0 },
});
