import type { MobileDashboard, MobileDashboardRange, MobileInventoryItem } from "@estateos/shared/mobile";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { InventoryPhoto } from "@/features/inventory/inventory-parts";
import { priceOf } from "@/features/inventory/inventory-model";
import { countOf } from "@/lib/count";
import { useLargeText } from "@/lib/text-scale";
import { cardEdge, useColors, useScheme } from "@/theme";
import { onBand, radius, size, type ColorToken } from "@/theme/tokens";

import { CountUp } from "./count-up";
import { LeadsChart } from "./leads-chart";
import { bucketLabel, changeLine, dueFigures, newLeadsWidget, outcomeCaptions, periodDays, RANGE_CHOICES, stageRows } from "./today-model";

const DASH = "–";
const EMPTY_DAYS = Array.from({ length: 30 }, () => 0);

/** The soft shadow under rich cards in light mode; dark mode separates cards by colour alone. */
function useCardShadow() {
  const dark = useScheme() === "dark";
  return cardEdge(useColors(), dark ? null : {
    shadowColor: "#0A2C25", shadowOpacity: 0.07, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 2,
  });
}

/** Avatar, "Good morning," and the name, then the bell and "+" as round buttons; white on the band. */
export function TodayHeader({ greeting, name, initials, onAccount }: { greeting: string; name: string; initials: string | null; onAccount: () => void }) {
  return (
    <View style={styles.header}>
      <PressScale accessibilityRole="button" accessibilityLabel={`Account, ${name}`} onPress={onAccount} style={styles.avatar}>
        <Monogram initials={initials} size={46} tone="brand" />
      </PressScale>
      <View style={styles.headerText}>
        <Text variant="footnote" style={styles.onBandMuted}>{`${greeting},`}</Text>
        <Text variant="title3" numberOfLines={1} accessibilityRole="header" style={styles.onBand}>{name}</Text>
      </View>
      <PressScale accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} style={[styles.roundButton, styles.bandButton]}>
        <Glyph name="bellOutline" size={20} color={onBand.text} />
      </PressScale>
      <PressScale accessibilityRole="button" accessibilityLabel="New lead" onPress={() => router.push("/new-lead")} style={[styles.roundButton, styles.bandButton]}>
        <Glyph name="plus" size={20} color={onBand.text} weight="semibold" />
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
      style={[styles.search, styles.bandButton]}
    >
      <Glyph name="search" size={17} color={onBand.text} weight="medium" />
      <Text variant="subhead" numberOfLines={1} style={[styles.shrink, styles.onBandMuted]}>Search leads, contacts, properties</Text>
    </PressScale>
  );
}

/** One row of periods above every figure it changes: the chart, the cards and the stages below. */
export function PeriodPicker({ range, onChange }: { range: MobileDashboardRange; onChange: (range: MobileDashboardRange) => void }) {
  const colors = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.periods} accessibilityRole="radiogroup" accessibilityLabel="Period">
      {RANGE_CHOICES.map(choice => {
        const chosen = choice.range === range;
        return (
          <PressScale
            key={choice.range}
            accessibilityRole="radio"
            accessibilityLabel={choice.label}
            accessibilityState={{ checked: chosen }}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => onChange(choice.range)}
            style={[styles.period, chosen ? styles.periodChosen : null]}
          >
            <Text variant="footnote" weight="600" style={{ color: chosen ? colors.heroEnd : onBand.text }}>{choice.short}</Text>
          </PressScale>
        );
      })}
    </ScrollView>
  );
}

/** New leads in the period, straight on the band: the count, how it compares with the period before, and the chart. */
export function LeadsHero({ dashboard, live = true }: { dashboard: MobileDashboard | undefined; /** False without internet: the figures are then only the last ones. */ live?: boolean }) {
  const leads = dashboard?.leads.status === "ok" ? dashboard.leads.data : null;
  const widget = dashboard && leads ? newLeadsWidget(leads, dashboard.bucket, periodDays(dashboard.from, dashboard.to)) : null;
  const change = dashboard && leads?.change ? changeLine(leads.change.leads, dashboard.versus) : null;
  const label = dashboard?.label ?? "Last 30 days";
  const values = widget?.daily ?? EMPTY_DAYS;
  return (
    <View style={styles.leads}>
      <PressScale
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={["New leads", label, widget ? String(widget.total) : "loading", widget?.perDay, change && change.direction === "down" ? `down ${change.text}` : change && change.direction === "up" ? `up ${change.text}` : change?.text].filter(Boolean).join(", ")}
        onPress={() => router.navigate("/leads")}
        style={styles.figures}
      >
        <View style={styles.leadsHead}>
          <Text variant="subhead" weight="600" style={[styles.shrink, styles.onBandMuted]}>New leads</Text>
          {live ? (
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text variant="caption2" weight="700" style={styles.onBand}>LIVE</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.leadsValue}>
          {widget ? <CountUp value={widget.total} variant="statLarge" style={[styles.leadsNumber, styles.onBand]} /> : <Text variant="statLarge" style={[styles.leadsNumber, styles.onBand]}>{DASH}</Text>}
          <View style={styles.leadsSide}>
            {change ? (
              <View style={styles.change}>
                {change.direction === "flat" ? null : <View style={change.direction === "down" ? styles.down : null}><Glyph name="arrowUp" size={12} color={onBand.text} weight="bold" /></View>}
                <Text variant="caption" weight="600" style={styles.onBand}>{change.text}</Text>
              </View>
            ) : null}
            {widget ? <Text variant="footnote" style={styles.onBandMuted}>{widget.perDay}</Text> : null}
          </View>
        </View>
      </PressScale>
      {/* One bar says nothing the count does not. */}
      {values.length > 1 ? (
        <LeadsChart
          values={values}
          labels={widget?.labels ?? ["", "", ""]}
          detail={index => (dashboard && leads?.volume[index] ? `${bucketLabel(leads.volume[index].date, dashboard.bucket)}: ${countOf(leads.volume[index].count, "lead")}` : "")}
        />
      ) : null}
    </View>
  );
}

interface Metric { label: string; value: string; caption: string | null; captionColor?: ColorToken; symbol: SymbolName; color: ColorToken; href: Href }

/**
 * Won, Negotiating, All leads and Due today: one card each, two by two, each with its own sign and colour.
 * The server calls the third figure `openLeads`, but it counts lost and won leads too.
 */
export function MetricCards({ dashboard }: { dashboard: MobileDashboard | undefined }) {
  const colors = useColors();
  const shadow = useCardShadow();
  const large = useLargeText();
  const leads = dashboard?.leads.status === "ok" ? dashboard.leads.data : null;
  const pipeline = dashboard?.pipeline.status === "ok" ? dashboard.pipeline.data : null;
  const due = dashboard?.tasks.status === "ok" ? dueFigures(dashboard.tasks.data) : null;
  const captions = leads && pipeline ? outcomeCaptions(leads, pipeline.negotiation) : null;
  const metrics: Metric[] = [
    { label: "Won", value: leads ? String(leads.won) : DASH, caption: captions?.won ?? null, symbol: "checkCircle", color: "successText", href: "/pipeline" },
    { label: "Negotiating", value: pipeline ? String(pipeline.negotiation) : DASH, caption: captions?.negotiating ?? null, symbol: "trendUp", color: "goldText", href: "/pipeline" },
    { label: "All leads", value: pipeline ? String(pipeline.openLeads) : DASH, caption: pipeline ? "all time" : null, symbol: "target", color: "tint", href: "/pipeline" },
    { label: "Due today", value: due?.value ?? DASH, caption: due?.caption ?? null, captionColor: due?.overdue ? "overdueText" : undefined, symbol: "calendar", color: due?.overdue ? "overdueText" : "infoText", href: "/agenda" },
  ];
  return (
    <View style={styles.metrics}>
      {metrics.map(metric => (
        <PressScale
          key={metric.label}
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={[metric.label, metric.value, metric.caption].filter(Boolean).join(", ")}
          onPress={() => router.push(metric.href)}
          style={[styles.metric, large ? styles.metricWide : null, { backgroundColor: colors.surface }, shadow]}
        >
          <View style={styles.metricHead}>
            <View style={[styles.metricSign, { backgroundColor: `${colors[metric.color]}1F` }]}><Glyph name={metric.symbol} size={17} color={colors[metric.color]} /></View>
            <Text variant="footnote" weight="500" color="secondaryLabel" numberOfLines={1} style={styles.shrink}>{metric.label}</Text>
          </View>
          {/^\d+$/.test(metric.value)
            ? <CountUp value={Number(metric.value)} variant="statSmall" durationMs={800} style={[styles.metricValue, { color: colors.label }]} />
            : <Text variant="statSmall" style={styles.metricValue}>{metric.value}</Text>}
          <Text variant="caption" weight={metric.captionColor ? "600" : "400"} color={metric.captionColor ?? "secondaryLabel"} numberOfLines={1}>{metric.caption ?? " "}</Text>
        </PressScale>
      ))}
    </View>
  );
}

/** Where the period's leads stand: one bar for each stage that holds any, in the pipeline's order. */
export function StagesCard({ dashboard }: { dashboard: MobileDashboard | undefined }) {
  const colors = useColors();
  const shadow = useCardShadow();
  const rows = dashboard?.leads.status === "ok" ? stageRows(dashboard.leads.data.stages) : [];
  if (!dashboard || !rows.length) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Leads by stage" onSeeAll={() => router.push("/pipeline")} seeAllLabel="See all leads by stage in Pipeline" />
      <View style={[styles.card, { backgroundColor: colors.surface }, shadow]}>
        {rows.map(row => (
          <View key={row.label} accessible accessibilityLabel={`${row.label}, ${countOf(row.count, "lead")}`} style={styles.stage}>
            <View style={styles.stageText}>
              <Text variant="subhead" numberOfLines={1} style={styles.shrink}>{row.label}</Text>
              <Text variant="subhead" weight="600" style={styles.figure}>{row.count.toLocaleString("en-GB")}</Text>
            </View>
            <View style={[styles.stageTrack, { backgroundColor: colors.fill }]}>
              <View style={[styles.stageBar, { width: `${Math.max(3, row.share * 100)}%`, backgroundColor: colors.chartPeak }]} />
            </View>
          </View>
        ))}
        <Text variant="caption" color="secondaryLabel">{`Leads added in this period: ${dashboard.label.toLowerCase()}`}</Text>
      </View>
    </View>
  );
}

const QUICK: { label: string; symbol: SymbolName; href: "/new-lead" | "/agenda" | "/inventory" | "/ask-ai" }[] = [
  { label: "New Lead", symbol: "personAdd", href: "/new-lead" },
  { label: "Agenda", symbol: "calendarFill", href: "/agenda" },
  { label: "Inventory", symbol: "building", href: "/inventory" },
  { label: "Ask AI", symbol: "sparkles", href: "/ask-ai" },
];

/** Quick access: four shortcuts on one card, the first one filled. */
export function QuickAccess() {
  const colors = useColors();
  const shadow = useCardShadow();
  const large = useLargeText();
  return (
    <View accessibilityLabel="Quick access" style={[styles.card, styles.quickRow, large ? styles.quickWrap : null, { backgroundColor: colors.surface }, shadow]}>
      {QUICK.map((item, index) => (
        <PressScale key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => router.push(item.href)} style={[styles.quickItem, large ? styles.quickHalf : null]}>
          {index === 0 ? (
            <LinearGradient colors={[colors.actionStart, colors.actionEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickSign}><Glyph name={item.symbol} size={22} color={colors.onAction} /></LinearGradient>
          ) : <View style={[styles.quickSign, { backgroundColor: colors.circleFill }]}><Glyph name={item.symbol} size={22} color={colors.tint} /></View>}
          <Text variant="caption" weight="500" numberOfLines={1}>{item.label}</Text>
        </PressScale>
      ))}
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
          <LinearGradient colors={["rgba(3,18,15,0)", "rgba(3,18,15,0.78)"]} style={styles.photoShade} pointerEvents="none" />
          <View style={styles.photoText} pointerEvents="none">
            <View style={styles.shrink}>
              <Text variant="headline" numberOfLines={1} style={styles.onPhoto}>{priceOf(item)}</Text>
              <Text variant="footnote" numberOfLines={1} style={styles.onPhotoMuted}>{[item.name, item.place].filter(Boolean).join(" · ")}</Text>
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

/** Ask EstateOS AI: a deep emerald banner that opens the Ask AI tab. */
export function AskAiBanner() {
  const colors = useColors();
  return (
    <PressScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Ask EstateOS AI, answers from your CRM" onPress={() => router.navigate("/ask-ai")}>
      <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.banner, cardEdge(colors, null)]}>
        <View style={[styles.bannerIcon, styles.bandButton]}><Glyph name="sparkles" size={20} color={onBand.peak} /></View>
        <View style={styles.shrink}>
          <Text variant="headline" style={{ color: colors.onHero }}>Ask EstateOS AI</Text>
          <Text variant="footnote" style={{ color: colors.onHeroMuted }}>Answers from your CRM, in seconds</Text>
        </View>
        <Glyph name="arrowRight" size={17} color={colors.onHero} weight="semibold" />
      </LinearGradient>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 },
  headerText: { flex: 1, minWidth: 0 },
  avatar: { borderRadius: 25, borderWidth: 2, borderColor: onBand.edge },
  roundButton: { width: size.touch, height: size.touch, borderRadius: size.touch / 2, alignItems: "center", justifyContent: "center" },
  // Glass on the band: a faint white sheet and a bright hairline rim.
  bandButton: { backgroundColor: onBand.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: onBand.edge },
  search: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 46, borderRadius: 23, paddingHorizontal: 16, paddingVertical: 6 },
  onBand: { color: onBand.text },
  onBandMuted: { color: onBand.muted },
  periods: { gap: 6, flexGrow: 1 },
  period: { flexGrow: 1, minWidth: 54, minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: onBand.pill },
  periodChosen: { backgroundColor: "#FFFFFF" },
  leads: { gap: 16, paddingHorizontal: 4 },
  figures: { gap: 2 },
  leadsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: onBand.pill },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#56D68C" },
  leadsValue: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 6 },
  leadsNumber: { fontSize: 60, lineHeight: 66, fontWeight: "700", letterSpacing: -2.2 },
  leadsSide: { gap: 4, alignItems: "flex-start", flexShrink: 1 },
  change: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: onBand.pill },
  down: { transform: [{ rotate: "180deg" }] },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  // Two in a row: a little under half, and growing to share what is left of the gap.
  metric: { flexGrow: 1, flexBasis: "44%", minWidth: 0, borderRadius: 22, borderCurve: "continuous", padding: 14, gap: 4 },
  metricWide: { flexBasis: "100%" },
  metricHead: { flexDirection: "row", alignItems: "center", gap: 9 },
  metricSign: { width: 34, height: 34, borderRadius: 12, borderCurve: "continuous", alignItems: "center", justifyContent: "center" },
  metricValue: { fontSize: 32, lineHeight: 38, fontWeight: "700", letterSpacing: -0.8, marginTop: 4 },
  card: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 18, gap: 16 },
  section: { gap: 10 },
  stage: { gap: 7 },
  stageText: { flexDirection: "row", alignItems: "baseline", gap: 12 },
  stageTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  stageBar: { height: 8, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  figure: { fontVariant: ["tabular-nums"] },
  quickRow: { flexDirection: "row", justifyContent: "space-between", gap: 4, paddingHorizontal: 12, paddingVertical: 16 },
  // Two by two with large text: four names do not fit beside each other.
  quickWrap: { flexWrap: "wrap", rowGap: 18, columnGap: 0 },
  quickHalf: { width: "50%" },
  quickItem: { alignItems: "center", gap: 8, minWidth: 66 },
  quickSign: { width: 54, height: 54, borderRadius: 18, borderCurve: "continuous", alignItems: "center", justifyContent: "center" },
  sectionTitle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 4 },
  seeAll: { minHeight: size.touch, justifyContent: "center" },
  carousel: { gap: CARD_GAP, paddingHorizontal: 16 },
  photoCard: { width: CARD_WIDTH, height: 190, borderRadius: radius.photoCard, overflow: "hidden" },
  photoShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 120 },
  photoText: { position: "absolute", left: 14, right: 14, bottom: 14, flexDirection: "row", alignItems: "flex-end", gap: 10 },
  onPhoto: { color: "#FFFFFF" },
  onPhotoMuted: { color: "rgba(255,255,255,0.88)" },
  photoArrow: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  banner: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 16, flexDirection: "row", alignItems: "center", gap: 14 },
  bannerIcon: { width: 44, height: 44, borderRadius: 15, borderCurve: "continuous", alignItems: "center", justifyContent: "center" },
  shrink: { flex: 1, minWidth: 0 },
});
