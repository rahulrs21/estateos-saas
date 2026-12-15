import type { MobileDashboard, MobileDashboardRange } from "@estateos/shared/mobile";
import { Circle, Group, LinearGradient, Line as SkiaLine, vec } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Area, CartesianChart, Line, useChartPressState } from "victory-native";

import "@/lib/nativewind-interop";
import { Shimmer } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { Icon } from "@/design/icon";
import { useTheme } from "@/design/theme";
import { DURATION, EASE_IN_OUT, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { changeText, RANGE_LABELS, RANGES, rangeText } from "./ranges";

type Leads = Extract<MobileDashboard["leads"], { status: "ok" }>["data"];

const POINT_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * New leads over the period, as on the web's "Lead performance" card. Pressing and dragging scrubs
 * through the days with a tooltip and a tick per day. When the person changes the period, the new
 * line draws in (state indication); on an ordinary visit the chart is simply there.
 */
export function PerformanceCard({ dashboard, range, onRange, loading }: {
  dashboard: MobileDashboard | undefined;
  range: MobileDashboardRange;
  onRange: (range: MobileDashboardRange) => void;
  loading: boolean;
}) {
  const leads = dashboard?.leads.status === "ok" ? dashboard.leads.data : null;
  const failed = dashboard?.leads.status === "error" ? dashboard.leads.message : null;
  // Draw the line in only after the person picked another period, not on every visit.
  const [firstRange] = useState(range);
  const drawIn = range !== firstRange;
  return (
    <View>
      <View className="gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm shadow-black/5">
        <View className="flex-row items-start gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-xl bg-tile-teal"><ChartIcon /></View>
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-bold" accessibilityRole="header">Lead performance</Text>
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              New leads per {dashboard?.bucket ?? "day"}{dashboard ? ` · ${rangeText(dashboard.from, dashboard.to)}` : ""}
            </Text>
          </View>
        </View>

        <RangeTabs range={range} onRange={onRange} />

        {failed ? <Text className="text-sm text-destructive">{failed}</Text> : !leads ? (
          <View className="gap-3"><Shimmer height={180} rounded={16} /><Shimmer height={72} rounded={14} /></View>
        ) : (
          <>
            <Chart key={`${dashboard?.from}:${dashboard?.to}`} leads={leads} dimmed={loading} drawIn={drawIn} />
            <Summary leads={leads} days={RANGE_LABELS[range].days} versus={dashboard?.versus ?? "previous period"} />
          </>
        )}
      </View>
    </View>
  );
}

function ChartIcon() {
  const { tiles } = useTheme();
  return <Icon name="flag" size={16} color={tiles.teal.fg} />;
}

/** Today, 7D, 30D, 90D, 1Y: equal segments, so the indicator only slides (a transform). */
function RangeTabs({ range, onRange }: { range: MobileDashboardRange; onRange: (range: MobileDashboardRange) => void }) {
  const [width, setWidth] = useState(0);
  const index = RANGES.indexOf(range);
  const x = useSharedValue(index);
  useEffect(() => { x.set(withTiming(index, { duration: DURATION.indicator, easing: EASE_IN_OUT })); }, [index, x]);
  const segment = width / RANGES.length;
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * segment }] }));
  return (
    <View className="h-10 flex-row rounded-full bg-muted p-1" onLayout={event => setWidth(event.nativeEvent.layout.width - 8)} accessibilityRole="tablist">
      {width ? <Animated.View className="absolute bottom-1 left-1 top-1 rounded-full bg-primary" style={[{ width: segment }, indicator]} /> : null}
      {RANGES.map(item => (
        <Pressable
          key={item}
          accessibilityRole="tab"
          accessibilityLabel={RANGE_LABELS[item].long}
          accessibilityState={{ selected: item === range }}
          onPress={() => {
            if (item === range) return;
            void Haptics.selectionAsync().catch(() => undefined);
            onRange(item);
          }}
          className="flex-1 items-center justify-center"
        >
          <Text className={cn("text-xs font-bold", item === range ? "text-primary-foreground" : "text-muted-foreground")}>{RANGE_LABELS[item].short}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Chart({ leads, dimmed, drawIn }: { leads: Leads; dimmed: boolean; drawIn: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const data = useMemo(() => leads.volume.map((point, index) => ({ index, count: point.count, date: point.date })), [leads.volume]);
  const max = Math.max(1, ...data.map(point => point.count));
  const { state, isActive } = useChartPressState({ x: 0, y: { count: 0 } });
  const [active, setActive] = useState<number | null>(null);
  const draw = useSharedValue(reduceMotion || !drawIn ? 1 : 0);
  // The scrub guide follows the finger on the UI thread.
  const guide = useDerivedValue(() => [{ translateX: state.x.position.get() }]);

  useEffect(() => {
    if (reduceMotion || !drawIn) return;
    draw.set(withTiming(1, { duration: 300, easing: EASE_OUT }));
  }, [reduceMotion, drawIn, draw]);

  // A light tick each time the finger reaches another day, and the tooltip follows it.
  useAnimatedReaction(
    () => (state.isActive.get() ? state.matchedIndex.get() : -1),
    (current, previous) => {
      if (current === previous) return;
      scheduleOnRN(setActive, current < 0 ? null : current);
      if (current >= 0) scheduleOnRN(tick);
    },
  );

  const point = active !== null ? data[active] : undefined;
  const total = data.reduce((sum, item) => sum + item.count, 0);

  return (
    <View
      accessible
      accessibilityLabel={`Chart of new leads: ${total} in ${data.length} ${data.length === 1 ? "day" : "points"}, the most in one point ${max}.`}
      style={{ opacity: dimmed ? 0.55 : 1 }}
    >
      <View className="h-7 justify-center">
        {point ? (
          <View className="flex-row items-center gap-2 self-start rounded-full bg-foreground px-3 py-1">
            <Text className="text-xs font-bold text-background">{point.count} {point.count === 1 ? "lead" : "leads"}</Text>
            <Text className="text-xs text-background/80">{POINT_DAY.format(new Date(`${point.date}T00:00:00Z`))}</Text>
          </View>
        ) : (
          <Text className="text-xs text-muted-foreground">Press and drag the chart to see each day</Text>
        )}
      </View>
      <View style={{ height: 170 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CartesianChart data={data} xKey="index" yKeys={["count"]} domain={{ y: [0, max * 1.15] }} domainPadding={{ left: 6, right: 6, top: 8 }} chartPressState={state}>
          {({ points, chartBounds }) => (
            <>
              <Group opacity={draw}>
                <Area points={points.count} y0={chartBounds.bottom} curveType="natural">
                  <LinearGradient start={vec(0, chartBounds.top)} end={vec(0, chartBounds.bottom)} colors={[`${colors.primary}55`, `${colors.primary}00`]} />
                </Area>
              </Group>
              <Line points={points.count} color={colors.primary} strokeWidth={3} curveType="natural" strokeCap="round" end={draw} />
              {isActive ? (
                <>
                  <SkiaLine p1={vec(0, chartBounds.top)} p2={vec(0, chartBounds.bottom)} color={colors.border} strokeWidth={1} transform={guide} />
                  <Circle cx={state.x.position} cy={state.y.count.position} r={7} color={colors.card} />
                  <Circle cx={state.x.position} cy={state.y.count.position} r={4.5} color={colors.primary} />
                </>
              ) : null}
            </>
          )}
        </CartesianChart>
      </View>
    </View>
  );
}

function tick() {
  void Haptics.selectionAsync().catch(() => undefined);
}

/** The web card's four figures: total, average per day, best day and the change. */
function Summary({ leads, days, versus }: { leads: Leads; days: number; versus: string }) {
  const best = leads.volume.reduce<{ date: string; count: number } | null>((top, point) => (!top || point.count > top.count ? point : top), null);
  const average = leads.total / Math.max(1, days);
  const change = changeText(leads.change?.leads ?? null, versus);
  const cell = "flex-1 gap-0.5 p-3";
  return (
    <View className="overflow-hidden rounded-xl border border-border">
      <View className="flex-row border-b border-border">
        <View className={cn(cell, "border-r border-border")} accessible accessibilityLabel={`Total new leads, ${leads.total}`}>
          <Text className="text-xs text-muted-foreground">Total new leads</Text>
          <Text className="text-lg font-bold text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{(leads.total).toLocaleString("en-US")}</Text>
        </View>
        <View className={cell} accessible accessibilityLabel={`Average per day, ${average.toFixed(1)}`}>
          <Text className="text-xs text-muted-foreground">Average per day</Text>
          <Text className="text-lg font-bold" style={{ fontVariant: ["tabular-nums"] }}>{average.toFixed(1)}</Text>
        </View>
      </View>
      <View className="flex-row">
        <View className={cn(cell, "border-r border-border")} accessible accessibilityLabel={best && best.count ? `Best day, ${best.count} on ${POINT_DAY.format(new Date(`${best.date}T00:00:00Z`))}` : "Best day, none yet"}>
          <Text className="text-xs text-muted-foreground">Best day</Text>
          <Text className="text-lg font-bold" style={{ fontVariant: ["tabular-nums"] }}>
            {best && best.count ? best.count : "–"}
            {best && best.count ? <Text className="text-xs font-normal text-muted-foreground">{`  ${POINT_DAY.format(new Date(`${best.date}T00:00:00Z`))}`}</Text> : null}
          </Text>
        </View>
        <View className={cell} accessible accessibilityLabel={`Versus ${versus}, ${change?.text ?? "no comparison"}`}>
          <Text className="text-xs text-muted-foreground" numberOfLines={1}>Vs {versus}</Text>
          <Text className={cn("text-sm font-bold", change?.tone === "down" ? "text-destructive" : change?.tone === "up" ? "text-tile-green-fg" : "text-muted-foreground")} numberOfLines={1}>
            {change ? change.text.replace(` vs ${versus}`, "") : "–"}
          </Text>
        </View>
      </View>
    </View>
  );
}
