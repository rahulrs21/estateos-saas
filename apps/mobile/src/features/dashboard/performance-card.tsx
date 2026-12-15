import type { MobileDashboard, MobileDashboardRange } from "@estateos/shared/mobile";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, TurboModuleRegistry, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import "@/lib/nativewind-interop";
import { Shimmer } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { Icon } from "@/design/icon";
import { useTheme } from "@/design/theme";
import { DURATION, EASE_IN_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { changeText, RANGE_LABELS, RANGES, rangeText } from "./ranges";

type Leads = Extract<MobileDashboard["leads"], { status: "ok" }>["data"];

const POINT_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * The Skia line chart, only when the installed build has Skia's native module: loading it without
 * crashes the app ("RNSkiaModule could not be found"), even inside try/catch. Otherwise, plain bars.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
const skiaChart: typeof import("./performance-chart") | null = TurboModuleRegistry.get("RNSkiaModule") ? require("./performance-chart") : null;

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
            {skiaChart
              ? <skiaChart.Chart key={`${dashboard?.from}:${dashboard?.to}`} leads={leads} dimmed={loading} drawIn={drawIn} />
              : <BarChart leads={leads} dimmed={loading} />}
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

/** The same series as plain bars, for a build without Skia. */
export function BarChart({ leads, dimmed }: { leads: Leads; dimmed: boolean }) {
  const max = Math.max(1, ...leads.volume.map(point => point.count));
  const total = leads.volume.reduce((sum, point) => sum + point.count, 0);
  return (
    <View
      accessible
      accessibilityLabel={`Chart of new leads: ${total} in ${leads.volume.length} ${leads.volume.length === 1 ? "day" : "points"}, the most in one point ${max}.`}
      className="h-[150px] flex-row items-end gap-[2px]"
      style={{ opacity: dimmed ? 0.55 : 1 }}
    >
      {leads.volume.map(point => (
        <View key={point.date} className="flex-1 rounded-t-sm bg-primary/70" style={{ height: `${Math.max(2, (point.count / max) * 100)}%` }} />
      ))}
    </View>
  );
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
