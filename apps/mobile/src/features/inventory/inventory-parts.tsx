import type { MobileInventoryItem } from "@estateos/shared/mobile";
import { LinearGradient } from "expo-linear-gradient";
import { memo } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";

import { useFileSource } from "@/api/inbox";
import { inventoryMediaPath, useProperty } from "@/api/inventory";
import { Glyph } from "@/components/ui/glyph";
import { Photo } from "@/components/ui/photo";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { useLargeText } from "@/lib/text-scale";
import { cardEdge, useColors, useScheme } from "@/theme";
import { colors as palette, radius, type ColorToken } from "@/theme/tokens";

import { heroLines, rowLines, statusOf } from "./inventory-model";

/** A listing photo from the inventory, fetched with the member's sign-in; the grey slot until it arrives. */
export function InventoryPhoto({ mediaId, width, height, radius: corner, placeholder }: {
  mediaId: string | null; width: DimensionValue; height: DimensionValue; radius?: number; placeholder?: string;
}) {
  const source = useFileSource(mediaId ? inventoryMediaPath(mediaId) : null);
  return <Photo source={source.data ?? null} width={width} height={height} radius={corner} placeholder={placeholder} />;
}

/**
 * A property's cover where only its ID is known: Best Match and Ask AI name no photo. It comes from
 * the property's own request, so the property then opens at once. The grey slot without one.
 */
export function PropertyPhoto({ propertyId, width, height, radius: corner }: { propertyId: string; width: DimensionValue; height: DimensionValue; radius?: number }) {
  const { company } = useActiveCompany();
  const property = useProperty(company.id, propertyId);
  return <InventoryPhoto mediaId={property.data?.property.photoIds[0] ?? null} width={width} height={height} radius={corner} />;
}

/** The status as a small tinted pill ("Available" in green, "Reserved" in orange, others grey). */
function StatusPill({ label, color, onPhoto = false }: { label: string; color: ColorToken; onPhoto?: boolean }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  // Over a photo the pill is white in both modes, so it takes the light-mode ink.
  const ink = onPhoto ? palette.light[color] : colors[color];
  const fill = onPhoto ? "rgba(255,255,255,0.94)" : `${ink}${dark ? "33" : "1A"}`;
  return (
    <View style={[styles.status, { backgroundColor: fill }]}>
      <Text variant="caption" weight="700" style={{ color: ink }}>{label}</Text>
    </View>
  );
}

/**
 * The first result in the rich look: a tall photo card, the eyebrow and status as pills over the
 * photo, and the price and specs in white on a dark fade at the bottom, with a round arrow.
 */
export const InventoryHero = memo(function InventoryHero({ item, onPress, onLongPress }: { item: MobileInventoryItem; onPress: (propertyId: string) => void; onLongPress?: (item: MobileInventoryItem) => void }) {
  const colors = useColors();
  const lines = heroLines(item);
  const large = useLargeText();
  const status = statusOf(item);
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[lines.price, lines.detail, lines.eyebrow.toLowerCase(), status.label].join(", ")}
      onPress={() => onPress(item.propertyId)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={styles.hero}
    >
      <InventoryPhoto mediaId={item.coverMediaId} width="100%" height={large ? 380 : 230} radius={radius.richCard} placeholder="Property photo" />
      <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.66)"]} style={[styles.heroShade, large ? styles.heroShadeTall : null]} pointerEvents="none" />
      <View style={[styles.heroTop, large ? styles.heroTopStacked : null]} pointerEvents="none">
        {lines.eyebrow ? <View style={styles.eyebrowPill}><Text variant="caption" weight="700" style={styles.eyebrow}>{lines.eyebrow}</Text></View> : <View />}
        <StatusPill label={status.label} color={status.color} onPhoto />
      </View>
      <View style={styles.heroText} pointerEvents="none">
        <View style={styles.shrink}>
          <Text variant="title2" weight="700" numberOfLines={1} style={styles.onPhoto}>{lines.price}</Text>
          {lines.detail ? <Text variant="subhead" numberOfLines={2} style={styles.onPhotoMuted}>{lines.detail}</Text> : null}
        </View>
        <View style={styles.heroArrow}><Glyph name="arrowRight" size={15} color={colors.heroEnd} weight="bold" /></View>
      </View>
    </PressScale>
  );
});

/** The others, each as a soft card: a rounded photo, price, "project · beds", the status pill, a round green arrow. */
export const InventoryRow = memo(function InventoryRow({ item, onPress, onLongPress }: { item: MobileInventoryItem; onPress: (propertyId: string) => void; onLongPress?: (item: MobileInventoryItem) => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const lines = rowLines(item);
  const status = statusOf(item);
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[lines.price, lines.detail, status.label].filter(Boolean).join(", ")}
      onPress={() => onPress(item.propertyId)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <InventoryPhoto mediaId={item.coverMediaId} width={76} height={76} radius={16} />
      <View style={styles.rowText}>
        <Text variant="headline" numberOfLines={1}>{lines.price}</Text>
        {lines.detail ? <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{lines.detail}</Text> : null}
        <StatusPill label={status.label} color={status.color} />
      </View>
      <View style={[styles.arrow, { backgroundColor: colors.circleFill }]}><Glyph name="arrowRight" size={14} color={colors.tint} weight="bold" /></View>
    </PressScale>
  );
});

const styles = StyleSheet.create({
  hero: { borderRadius: radius.richCard, borderCurve: "continuous", overflow: "hidden" },
  heroShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 140 },
  heroShadeTall: { height: 280 },
  heroTopStacked: { flexDirection: "column", justifyContent: "flex-start" },
  heroTop: { position: "absolute", top: 12, left: 12, right: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  eyebrowPill: { backgroundColor: "rgba(0,0,0,0.45)", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, flexShrink: 1 },
  eyebrow: { color: "#FFFFFF", letterSpacing: 0.48 },
  heroText: { position: "absolute", left: 16, right: 12, bottom: 14, flexDirection: "row", alignItems: "flex-end", gap: 12 },
  heroArrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  onPhoto: { color: "#FFFFFF" },
  onPhotoMuted: { color: "rgba(255,255,255,0.86)" },
  shrink: { flex: 1, minWidth: 0 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, paddingRight: 14, borderRadius: radius.photoCard, borderCurve: "continuous" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  rowText: { flex: 1, minWidth: 0, gap: 3, alignItems: "flex-start" },
  status: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  arrow: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
