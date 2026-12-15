import type { MobileInventoryItem } from "@estateos/shared/mobile";
import { memo } from "react";
import { Pressable, StyleSheet, View, type DimensionValue } from "react-native";

import { useFileSource } from "@/api/inbox";
import { inventoryMediaPath } from "@/api/inventory";
import { Glyph } from "@/components/ui/glyph";
import { Separator } from "@/components/ui/grouped-section";
import { Photo } from "@/components/ui/photo";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, radius } from "@/theme/tokens";

import { heroLines, rowLines, statusOf } from "./inventory-model";

/** A listing photo from the inventory, fetched with the member's sign-in; the grey slot until it arrives. */
export function InventoryPhoto({ mediaId, width, height, radius: corner, placeholder }: {
  mediaId: string | null; width: DimensionValue; height: DimensionValue; radius?: number; placeholder?: string;
}) {
  const source = useFileSource(mediaId ? inventoryMediaPath(mediaId) : null);
  return <Photo source={source.data ?? null} width={width} height={height} radius={corner} placeholder={placeholder} />;
}

/** The first result, large: photo, "OFF PLAN · YAS ISLAND", the price, the specs. */
export const InventoryHero = memo(function InventoryHero({ item, onPress }: { item: MobileInventoryItem; onPress: (propertyId: string) => void }) {
  const colors = useColors();
  const lines = heroLines(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[lines.price, lines.detail, lines.eyebrow.toLowerCase(), statusOf(item).label].join(", ")}
      onPress={() => onPress(item.propertyId)}
      style={({ pressed }) => [styles.hero, { backgroundColor: colors.surface }, pressed ? styles.pressed : null]}
    >
      <InventoryPhoto mediaId={item.coverMediaId} width="100%" height={170} placeholder="Property photo" />
      <View style={styles.heroText}>
        {lines.eyebrow ? <Text variant="caption" weight="600" color="secondaryLabel" style={styles.eyebrow}>{lines.eyebrow}</Text> : null}
        <Text variant="title2" style={styles.heroPrice}>{lines.price}</Text>
        {lines.detail ? <Text variant="subhead" color="secondaryLabel" style={styles.heroDetail}>{lines.detail}</Text> : null}
      </View>
    </Pressable>
  );
});

/** A list row: 56 pt photo, price, "project · beds", the status in its colour, chevron. */
export const InventoryRow = memo(function InventoryRow({ item, first, last, onPress }: {
  item: MobileInventoryItem; first: boolean; last: boolean; onPress: (propertyId: string) => void;
}) {
  const colors = useColors();
  const lines = rowLines(item);
  const status = statusOf(item);
  return (
    <View style={[styles.cell, { backgroundColor: colors.surface }, first ? styles.first : null, last ? styles.last : null]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[lines.price, lines.detail, status.label].filter(Boolean).join(", ")}
        onPress={() => onPress(item.propertyId)}
        style={({ pressed }) => [styles.row, pressed ? { backgroundColor: colors.rowPressed } : null]}
      >
        <InventoryPhoto mediaId={item.coverMediaId} width={56} height={56} radius={9} />
        <View style={styles.rowText}>
          <Text variant="headline" numberOfLines={1}>{lines.price}</Text>
          {lines.detail ? <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{lines.detail}</Text> : null}
          <Text variant="footnote" color={status.color}>{status.label}</Text>
        </View>
        <Glyph name="chevronRight" size={13} color={colors.chevron} weight="semibold" />
      </Pressable>
      {last ? null : <Separator inset={84} />}
    </View>
  );
});

const styles = StyleSheet.create({
  hero: { borderRadius: radius.heroCard, borderCurve: "continuous", overflow: "hidden", shadowColor: "#000000", shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  heroText: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 14 },
  eyebrow: { letterSpacing: 0.48 },
  heroPrice: { marginTop: 2, letterSpacing: -0.22 },
  heroDetail: { marginTop: 2 },
  cell: { overflow: "hidden", borderCurve: "continuous" },
  first: { borderTopLeftRadius: radius.group, borderTopRightRadius: radius.group },
  last: { borderBottomLeftRadius: radius.group, borderBottomRightRadius: radius.group },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16 },
  rowText: { flex: 1, minWidth: 0 },
  pressed: { opacity: PRESSED_OPACITY },
});
