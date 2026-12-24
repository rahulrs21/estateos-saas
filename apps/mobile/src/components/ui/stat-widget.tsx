import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useLargeText } from "@/lib/text-scale";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, radius, type ColorToken } from "@/theme/tokens";

import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";

export interface StatWidgetProps {
  /** "New Leads", "Won", "Negotiating". */
  label: string;
  symbol: SymbolName;
  /** The label's colour: tint (New Leads), successText (Won), warningText (Negotiating). */
  labelColor: ColorToken;
  value: number | string;
  /** Under the value on small widgets ("3% win rate"), beside it on the large one ("2.2 per day"). */
  caption?: string;
  /** Top right of the large widget ("Last 30 days"). */
  aside?: string;
  /** large: the New Leads widget with its chart. small: half-width widgets. */
  size?: "large" | "small";
  onPress?: () => void;
  /** The chart, on the large widget. */
  children?: ReactNode;
}

/** Today's widgets: white, rounded 20, a coloured label, a big number. */
export function StatWidget({ label, symbol, labelColor, value, caption, aside, size = "small", onPress, children }: StatWidgetProps) {
  const colors = useColors();
  const large = size === "large";
  const accessibilityLabel = [label, String(value), caption, aside].filter(Boolean).join(", ");
  const body = (
    <>
      <View style={styles.header}>
        <View style={styles.label}>
          <Glyph name={symbol} size={16} color={colors[labelColor]} />
          <Text variant="subhead" weight="600" color={labelColor}>{label}</Text>
        </View>
        {large && aside ? <Text variant="footnote" color="secondaryLabel">{aside}</Text> : null}
      </View>
      {large ? (
        <View style={styles.valueLine}>
          <Text variant="statLarge">{value}</Text>
          {caption ? <Text variant="subhead" color="secondaryLabel">{caption}</Text> : null}
        </View>
      ) : (
        <>
          <Text variant="statSmall">{value}</Text>
          {caption ? <Text variant="footnote" color="secondaryLabel">{caption}</Text> : null}
        </>
      )}
      {children}
    </>
  );
  const style = [styles.widget, large ? styles.large : styles.small, { backgroundColor: colors.surface }];
  if (!onPress) return <View style={style} accessible accessibilityLabel={accessibilityLabel}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [style, pressed ? styles.pressed : null]}>
      {body}
    </Pressable>
  );
}

export interface BarSparklineProps {
  /** One count per day, oldest first (30 in the design). */
  values: readonly number[];
  height?: number;
  /** Under the bars: start, middle and end ("16 Nov", "Best day: 17 Nov, 50 leads", "15 Dec"). */
  labels?: readonly [string, string, string];
}

/** Bar heights: the best day fills the chart; other days scale to it, at least 4 tall; days without any are a 3 pt stub. */
export function barHeights(values: readonly number[], height: number) {
  const max = Math.max(0, ...values);
  return values.map(value => (value <= 0 || max === 0 ? 3 : Math.max(4, Math.round((value / max) * height))));
}

/** Thin daily bars: the best day in the tint, other days with leads lighter, empty days grey. Decorative; the widget's text carries the numbers. */
export function BarSparkline({ values, height = 52, labels }: BarSparklineProps) {
  const colors = useColors();
  const large = useLargeText();
  const max = Math.max(0, ...values);
  const heights = barHeights(values, height);
  return (
    <View style={styles.chart} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.bars, { height }]}>
        {values.map((value, index) => {
          const color = value <= 0 ? colors.chartEmpty : value === max ? colors.chartPeak : colors.chartBar;
          return <View key={index} style={[styles.bar, { height: heights[index], backgroundColor: color, borderRadius: value <= 0 ? 2 : 3 }]} />;
        })}
      </View>
      {labels ? (
        <View style={styles.labels}>
          {/* With large text only the middle one, the best day, fits. */}
          {labels.map((label, index) => large && index !== 1 ? null : <Text key={index} variant="caption" color="secondaryLabel">{label}</Text>)}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  widget: { borderRadius: radius.widget, borderCurve: "continuous" },
  large: { padding: 16, gap: 10 },
  small: { paddingVertical: 14, paddingHorizontal: 16, gap: 2, flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { flexDirection: "row", alignItems: "center", gap: 6 },
  valueLine: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  chart: { gap: 10 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 4 },
  bar: { flex: 1 },
  labels: { flexDirection: "row", justifyContent: "space-between" },
  pressed: { opacity: PRESSED_OPACITY },
});
