import { series, seriesOther } from "@estateos/shared/tokens";
import type { MobileDashboard } from "@estateos/shared/mobile";
import { Canvas, Path, Skia } from "@shopify/react-native-skia";
import { useMemo } from "react";
import { View } from "react-native";

import { Shimmer } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/design/theme";

type Sources = Extract<MobileDashboard["leads"], { status: "ok" }>["data"]["sources"];

const SIZE = 132;
const STROKE = 18;
const GAP = 0.012;

/**
 * Lead sources by channel, as on the web's donut, with the total in the middle and a bar per
 * channel. Still: this is data, read on a screen opened many times a day.
 */
export function SourcesCard({ dashboard }: { dashboard: MobileDashboard | undefined }) {
  const { scheme } = useTheme();
  const sources = dashboard?.leads.status === "ok" ? dashboard.leads.data.sources : null;
  const failed = dashboard?.leads.status === "error" ? dashboard.leads.message : null;
  const palette = useMemo(() => [...series[scheme]], [scheme]);
  const colorOf = (label: string, index: number) => (label === "Other" ? seriesOther[scheme] : palette[index % palette.length] ?? seriesOther[scheme]);

  return (
    <View>
      <View className="gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm shadow-black/5">
        <View className="gap-0.5">
          <Text className="text-base font-bold" accessibilityRole="header">Lead sources</Text>
          <Text className="text-xs text-muted-foreground">New leads by channel{dashboard ? ` · ${dashboard.label.toLowerCase()}` : ""}</Text>
        </View>
        {failed ? <Text className="text-sm text-destructive">{failed}</Text> : !sources ? (
          <View className="flex-row items-center gap-4"><Shimmer width={SIZE} height={SIZE} rounded={SIZE / 2} /><View className="flex-1 gap-3"><Shimmer height={14} /><Shimmer height={14} /><Shimmer height={14} /></View></View>
        ) : !sources.total ? (
          <Text className="text-sm text-muted-foreground">No new leads in this period yet.</Text>
        ) : (
          <View className="flex-row items-center gap-4">
            <Donut key={sources.slices.map(slice => `${slice.label}:${slice.count}`).join("|")} sources={sources} colorOf={colorOf} />
            <View className="flex-1 gap-3">
              {sources.slices.map((slice, index) => (
                <LegendRow key={slice.label} label={slice.label} count={slice.count} percent={slice.percent} color={colorOf(slice.label, index)} />
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

function Donut({ sources, colorOf }: { sources: Sources; colorOf: (label: string, index: number) => string }) {
  // Each slice starts where the ones before it end.
  const segments = sources.slices.map((slice, index) => {
    const start = sources.slices.slice(0, index).reduce((sum, previous) => sum + previous.count, 0) / sources.total;
    return { start, end: start + slice.count / sources.total, color: colorOf(slice.label, index), label: slice.label };
  });

  return (
    <View style={{ width: SIZE, height: SIZE }} accessible accessibilityLabel={`${sources.total} new leads: ${sources.slices.map(slice => `${slice.label} ${slice.percent}%`).join(", ")}`}>
      <Canvas style={{ width: SIZE, height: SIZE }}>
        {segments.map(segment => <Segment key={segment.label} {...segment} gap={segments.length > 1 ? GAP : 0} />)}
      </Canvas>
      <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
        <Text className="text-xl font-bold text-foreground" style={{ fontVariant: ["tabular-nums"] }} maxFontSizeMultiplier={1.3}>{(sources.total).toLocaleString("en-US")}</Text>
        <Text className="text-xs text-muted-foreground">leads</Text>
      </View>
    </View>
  );
}

/** One slice of the donut. */
function Segment({ start, end, color, gap }: { start: number; end: number; color: string; gap: number }) {
  const path = useMemo(() => {
    const inset = STROKE / 2;
    const rect = Skia.XYWHRect(inset, inset, SIZE - STROKE, SIZE - STROKE);
    const from = (start + gap / 2) * 360 - 90;
    const angle = Math.max(0.5, (end - start - gap) * 360);
    return Skia.PathBuilder.Make().arcToOval(rect, from, angle, true).build();
  }, [start, end, gap]);
  return <Path path={path} style="stroke" strokeWidth={STROKE} strokeCap="butt" color={color} />;
}

function LegendRow({ label, count, percent, color }: { label: string; count: number; percent: number; color: string }) {
  return (
    <View className="gap-1.5" accessible accessibilityLabel={`${label}, ${count} leads, ${percent}%`}>
      <View className="flex-row items-center gap-2">
        <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        <Text className="flex-1 text-sm font-medium" numberOfLines={1}>{label}</Text>
        <Text className="text-sm font-bold" style={{ fontVariant: ["tabular-nums"] }}>{count}</Text>
        <Text className="w-9 text-right text-xs text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>{percent}%</Text>
      </View>
      <View className="h-1 overflow-hidden rounded-full bg-muted">
        <View className="h-full rounded-full" style={{ backgroundColor: color, width: `${Math.max(percent, 2)}%` }} />
      </View>
    </View>
  );
}
