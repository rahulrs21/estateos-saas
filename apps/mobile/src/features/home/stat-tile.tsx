import { spacing } from "@estateos/shared/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { GlassSurface } from "@/design/glass";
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
  /** Makes the tile a button, e.g. to open the matching list. */
  onPress?: () => void;
  accessibilityHint?: string;
}

/** One number on Home, on a glass tile with a tinted icon. */
export function StatTile({ label, icon, tone, value, onPress, accessibilityHint }: StatTileProps) {
  const { tiles, colors } = useTheme();
  const tint = tiles[tone];
  const spoken = value === undefined ? `${label}, loading` : value === null ? `${label}, unavailable` : `${label}, ${value}`;
  const body = (
    <GlassSurface style={styles.tile}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: tint.bg }]}>
          <Icon name={icon} size={18} color={tint.fg} />
        </View>
        {onPress ? <Icon name="chevronRight" size={14} color={colors.mutedForeground} /> : null}
      </View>
      {value === undefined ? <Skeleton width={56} height={30} /> : (
        <Text variant="title1" weight="800" maxFontSizeMultiplier={1.3}>{value === null ? "–" : value.toLocaleString("en-US")}</Text>
      )}
      <Text variant="footnote" tone="muted" numberOfLines={2}>{label}</Text>
    </GlassSurface>
  );
  if (!onPress) return <View style={styles.cell} accessible accessibilityLabel={spoken}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.cell, pressed ? styles.pressed : null]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: { flexGrow: 1, flexBasis: 140 },
  tile: { minHeight: 132, padding: spacing[4], gap: spacing[2] },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
});
