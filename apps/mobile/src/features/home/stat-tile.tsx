import { radius, spacing } from "@estateos/shared/tokens";
import { StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/design/icon";
import { Skeleton } from "@/design/skeleton";
import { Text } from "@/design/text";
import { useTheme, type Theme } from "@/design/theme";

export interface StatTileProps {
  label: string;
  icon: IconName;
  tone: keyof Theme["tiles"];
  /** Undefined while loading; null when it could not be loaded. */
  value: number | null | undefined;
}

/** One number on Home, e.g. unread conversations, in the web dashboard's tinted-tile style. */
export function StatTile({ label, icon, tone, value }: StatTileProps) {
  const { colors, tiles } = useTheme();
  const tint = tiles[tone];
  const spoken = value === undefined ? `${label}, loading` : value === null ? `${label}, unavailable` : `${label}, ${value}`;
  return (
    <View style={[styles.tile, { backgroundColor: colors.card, borderColor: colors.border }]} accessible accessibilityLabel={spoken}>
      <View style={[styles.icon, { backgroundColor: tint.bg }]}>
        <Icon name={icon} size={18} color={tint.fg} />
      </View>
      {value === undefined ? <Skeleton width={48} height={28} /> : (
        <Text variant="title1" maxFontSizeMultiplier={1.3}>{value === null ? "–" : value.toLocaleString("en-US")}</Text>
      )}
      <Text variant="footnote" tone="muted" numberOfLines={2}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: 140, minHeight: 128, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing[4], gap: spacing[2] },
  icon: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
