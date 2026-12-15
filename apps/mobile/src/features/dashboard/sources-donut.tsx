import type { MobileDashboard } from "@estateos/shared/mobile";
import { Canvas, Path, Skia } from "@shopify/react-native-skia";
import { useMemo } from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";

/*
 * The lead sources donut, drawn with Skia. Loaded by sources-card.tsx only when the installed build
 * includes Skia's native module.
 */

type Sources = Extract<MobileDashboard["leads"], { status: "ok" }>["data"]["sources"];

export const SIZE = 132;
const STROKE = 18;
const GAP = 0.012;

export function Donut({ sources, colorOf }: { sources: Sources; colorOf: (label: string, index: number) => string }) {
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
