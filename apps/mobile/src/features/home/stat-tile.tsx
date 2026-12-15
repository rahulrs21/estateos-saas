import { spacing } from "@estateos/shared/tokens";
import { StyleSheet, View } from "react-native";

import { Gradient } from "@/design/gradient";
import { Icon, type IconName } from "@/design/icon";
import { PressScale } from "@/design/motion";
import { Skeleton } from "@/design/skeleton";
import { Text } from "@/design/text";
import { elevation, useTheme, type Theme } from "@/design/theme";

export interface StatTileProps {
  label: string;
  icon: IconName;
  tone: keyof Theme["tiles"];
  /** Undefined while loading; null when it could not be loaded. */
  value: number | null | undefined;
  /** Makes the tile a button, e.g. to open the matching list. */
  onPress?: () => void;
  accessibilityHint?: string;
  /** A breathing dot while the number is above zero, for things that need attention (overdue). */
  alert?: boolean;
}

/** One number on Home: a card with a tinted wash, its icon, and a number that counts up. */
export function StatTile({ label, icon, tone, value, onPress, accessibilityHint, alert = false }: StatTileProps) {
  const theme = useTheme();
  const { tiles, colors, materials } = theme;
  const tint = tiles[tone];
  const spoken = value === undefined ? `${label}, loading` : value === null ? `${label}, unavailable` : `${label}, ${value}`;
  const body = (
    <View style={[styles.shadow, elevation(theme, 1)]}>
      <View style={[styles.tile, { backgroundColor: colors.card, borderColor: materials.glassBorder }]}>
        <Gradient colors={[tint.bg, colors.card]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 0.9 }} style={StyleSheet.absoluteFill} />
        <View style={styles.top}>
          <View style={[styles.icon, { backgroundColor: tint.fg }]}>
            <Icon name={icon} size={18} color={colors.card} />
          </View>
          <View style={styles.topEnd}>
            {alert && value ? <View style={[styles.dot, { backgroundColor: tint.fg }]} /> : null}
            {onPress ? <Icon name="chevronRight" size={14} color={colors.mutedForeground} /> : null}
          </View>
        </View>
        {value === undefined ? <Skeleton width={56} height={34} /> : value === null ? (
          <Text variant="title1" weight="800" maxFontSizeMultiplier={1.3}>–</Text>
        ) : (
          <Text variant="title1" weight="800" style={styles.number} maxFontSizeMultiplier={1.3}>{(value).toLocaleString("en-US")}</Text>
        )}
        <Text variant="footnote" weight="600" tone="muted" numberOfLines={2}>{label}</Text>
      </View>
    </View>
  );
  if (!onPress) return <View style={styles.cell} accessible accessibilityLabel={spoken}>{body}</View>;
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={spoken} accessibilityHint={accessibilityHint} onPress={onPress} style={styles.cell}>
      {body}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  cell: { flexGrow: 1, flexBasis: 140 },
  shadow: { borderRadius: 24 },
  tile: { minHeight: 140, padding: spacing[4], gap: spacing[2], borderRadius: 24, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topEnd: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  number: { fontSize: 34, lineHeight: 40, letterSpacing: -1 },
});
