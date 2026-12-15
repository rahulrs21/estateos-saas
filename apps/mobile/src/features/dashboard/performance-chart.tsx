import type { MobileDashboard } from "@estateos/shared/mobile";
import { Circle, Group, LinearGradient, Line as SkiaLine, vec } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useAnimatedReaction, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Area, CartesianChart, Line, useChartPressState } from "victory-native";

import { Text } from "@/components/ui/text";
import { useTheme } from "@/design/theme";
import { EASE_OUT } from "@/lib/motion";

/*
 * The lead performance line chart, drawn with Skia (victory-native). Loaded by performance-card.tsx
 * only when the installed build includes Skia's native module.
 */

type Leads = Extract<MobileDashboard["leads"], { status: "ok" }>["data"];

const POINT_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function Chart({ leads, dimmed, drawIn }: { leads: Leads; dimmed: boolean; drawIn: boolean }) {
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
