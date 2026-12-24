import type { MobilePropertyDetail } from "@estateos/shared/mobile";
import { BlurView } from "expo-blur";
import { createContext, useContext, type ReactNode } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";

import { AppleGlass, useAppleGlass } from "@/components/ui/apple-glass";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { appConfig } from "@/lib/app-config";
import { useLargeText } from "@/lib/text-scale";
import { cardEdge, useColors, useGlass, useScheme } from "@/theme";
import { hairline, PRESSED_OPACITY, radius } from "@/theme/tokens";

import { infoStrip, mapsUrl } from "./property-model";

const Grouped = createContext(false);

/** What a button over the photo is made of: Apple's glass on iOS 26, else a light blur. */
function Frost() {
  const apple = useAppleGlass();
  if (apple) return <AppleGlass radius={20} look="regular" scheme="light" />;
  return <><BlurView intensity={30} tint="light" style={StyleSheet.absoluteFill} /><View style={[StyleSheet.absoluteFill, styles.frostFill]} /></>;
}

/** Frosted buttons beside each other over the photo; in Liquid Glass one frosted body holds them. */
export function FrostedGroup({ children }: { children: ReactNode }) {
  const glass = useGlass();
  return (
    <Grouped.Provider value={glass}>
      <View style={glass ? styles.frostedGroup : styles.frostedRow}>
        {glass ? <Frost /> : null}
        {children}
      </View>
    </Grouped.Provider>
  );
}

/** A round frosted button over the photo (back, share, more), 40 pt with a 44 pt touch area. */
export function FrostedButton({ symbol, label, onPress }: { symbol: SymbolName; label: string; onPress: () => void }) {
  const grouped = useContext(Grouped);
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={grouped ? { top: 4, bottom: 4 } : 4} style={[styles.frosted, grouped ? styles.wider : null]}>
      {grouped ? null : <Frost />}
      <Glyph name={symbol} size={17} color="#000000" weight="semibold" />
    </PressScale>
  );
}

/** The facts as four mint tiles: BEDS 3, BATHS 4, SQ FT 2,350, AED/SQ FT 1,196. */
export function InfoStrip({ property }: { property: MobilePropertyDetail["property"] }) {
  const colors = useColors();
  const cells = infoStrip(property);
  const large = useLargeText();
  return (
    <View style={[styles.strip, large ? styles.stripWrap : null]} accessible accessibilityLabel={cells.map(cell => `${cell.label.toLowerCase()} ${cell.value}`).join(", ")}>
      {cells.map(cell => (
        <View key={cell.label} style={[styles.cell, large ? styles.cellHalf : null, { backgroundColor: colors.circleFill }]}>
          <Text variant="caption2" weight="700" color="secondaryLabel" style={styles.cellLabel} numberOfLines={1}>{cell.label}</Text>
          <Text variant="headline" weight="700" color="tint" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{cell.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** A white card with a mint icon circle and a title (Details, Location). */
export function InfoCard({ symbol, title, children }: { symbol: SymbolName; title: string; children: ReactNode }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}>
      <View style={styles.cardTitle}>
        <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name={symbol} size={16} color={colors.tint} /></View>
        <Text variant="headline" accessibilityRole="header">{title}</Text>
      </View>
      {children}
    </View>
  );
}

/** A label and its value on one line (under each other with large text), with a hairline above all but the first. */
export function InfoRow({ label, value, first }: { label: string; value: string; first: boolean }) {
  const colors = useColors();
  const large = useLargeText();
  return (
    <View style={[styles.infoRow, large ? styles.infoStacked : null, first ? null : { borderTopWidth: hairline, borderTopColor: colors.separator }]} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text variant="subhead" color="secondaryLabel">{label}</Text>
      <Text variant="subhead" weight="600" numberOfLines={large ? undefined : 2} style={large ? null : styles.infoValue}>{value}</Text>
    </View>
  );
}

/**
 * LOCATION: the map with a pin, or an area when the property's location is approximate. iPhone
 * draws Apple Maps; Android draws Google Maps only in builds with a Maps key, and otherwise shows
 * the place with a link to the maps app. Tapping opens the maps app.
 */
export function LocationMap({ location, place }: { location: NonNullable<MobilePropertyDetail["location"]>; place: string }) {
  const colors = useColors();
  const openMaps = () => { void Linking.openURL(mapsUrl(location, place, Platform.OS)); };
  const canDraw = Platform.OS === "ios" || appConfig().androidMaps;
  const span = location.precision === "EXACT" ? 0.012 : Math.max(0.02, ((location.radiusMeters ?? 1000) / 111_000) * 3);

  if (!canDraw) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${place}, open in Maps`} onPress={openMaps} style={({ pressed }) => [styles.mapFallback, { backgroundColor: colors.circleFill }, pressed ? styles.pressed : null]}>
        <Glyph name="map" size={22} color={colors.tint} />
        <View style={styles.fallbackText}>
          <Text variant="body">{place || "Location"}</Text>
          <Text variant="subhead" color="tint">Open in Maps</Text>
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Map of ${place || "the property"}, open in Maps`} onPress={openMaps} style={styles.map}>
      <MapView
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        liteMode
        initialRegion={{ latitude: location.latitude, longitude: location.longitude, latitudeDelta: span, longitudeDelta: span }}
      >
        {location.precision === "EXACT" ? (
          <Marker coordinate={{ latitude: location.latitude, longitude: location.longitude }} tracksViewChanges={false} anchor={{ x: 0.5, y: 1 }}>
            <View style={[styles.pin, { backgroundColor: colors.destructive }]}><Glyph name="house" size={14} color="#FFFFFF" /></View>
          </Marker>
        ) : (
          <Circle center={{ latitude: location.latitude, longitude: location.longitude }} radius={location.radiusMeters ?? 1000} strokeColor={colors.destructive} fillColor="rgba(215,0,21,0.12)" />
        )}
      </MapView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frosted: { width: 40, height: 40, borderRadius: 20, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  frostedRow: { flexDirection: "row", gap: 10 },
  frostedGroup: { flexDirection: "row", borderRadius: 20, overflow: "hidden" },
  // 44 pt wide: neighbours touch, so there is no room for a touch area beyond the button.
  wider: { width: 44 },
  frostFill: { backgroundColor: "rgba(255,255,255,0.88)" },
  strip: { flexDirection: "row", gap: 8 },
  // Two by two with large text.
  stripWrap: { flexWrap: "wrap" },
  cellHalf: { flexBasis: "45%" },
  cell: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, borderCurve: "continuous" },
  cellLabel: { letterSpacing: 0.44 },
  card: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 16, gap: 10 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  cardTitle: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 2 },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  infoRow: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, paddingVertical: 10 },
  infoStacked: { flexDirection: "column", alignItems: "flex-start", gap: 2 },
  infoValue: { flexShrink: 1, textAlign: "right" },
  map: { height: 180, borderRadius: 18, borderCurve: "continuous", overflow: "hidden" },
  pin: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center", shadowColor: "#000000", shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  mapFallback: { minHeight: 64, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  fallbackText: { flex: 1 },
  pressed: { opacity: PRESSED_OPACITY },
});
