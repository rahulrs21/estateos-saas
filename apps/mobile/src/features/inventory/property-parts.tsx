import type { MobilePropertyDetail } from "@estateos/shared/mobile";
import { BlurView } from "expo-blur";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";

import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { appConfig } from "@/lib/app-config";
import { useColors } from "@/theme";
import { hairline, PRESSED_OPACITY, radius } from "@/theme/tokens";

import { infoStrip, mapsUrl } from "./property-model";

/** A round frosted button over the photo (back, share, more), 36 pt with a 44 pt touch area. */
export function FrostedButton({ symbol, label, onPress }: { symbol: SymbolName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.frosted, pressed ? styles.pressed : null]}>
      <BlurView intensity={30} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.frostFill]} />
      <Glyph name={symbol} size={17} color="#000000" weight="semibold" />
    </Pressable>
  );
}

/** BEDS 3 | BATHS 4 | SQ FT 2,350 | AED/SQ FT 1,196, with hairline dividers, as on the App Store. */
export function InfoStrip({ property }: { property: MobilePropertyDetail["property"] }) {
  const colors = useColors();
  const cells = infoStrip(property);
  return (
    <View style={[styles.strip, { backgroundColor: colors.surface }]} accessible accessibilityLabel={cells.map(cell => `${cell.label.toLowerCase()} ${cell.value}`).join(", ")}>
      {cells.map((cell, index) => (
        <View key={cell.label} style={[styles.cell, index > 0 ? { borderLeftWidth: hairline, borderLeftColor: colors.separator } : null]}>
          <Text variant="caption2" weight="600" color="secondaryLabel" style={styles.cellLabel} numberOfLines={1}>{cell.label}</Text>
          <Text variant="title3" color="monogramText" numberOfLines={1}>{cell.value}</Text>
        </View>
      ))}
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
      <Pressable accessibilityRole="button" accessibilityLabel={`${place}, open in Maps`} onPress={openMaps} style={({ pressed }) => [styles.mapFallback, { backgroundColor: colors.surface }, pressed ? styles.pressed : null]}>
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
  frosted: { width: 36, height: 36, borderRadius: 18, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  frostFill: { backgroundColor: "rgba(255,255,255,0.85)" },
  strip: { flexDirection: "row", borderRadius: radius.group, borderCurve: "continuous", paddingVertical: 12 },
  cell: { flex: 1, alignItems: "center", gap: 3, paddingHorizontal: 4 },
  cellLabel: { letterSpacing: 0.44 },
  map: { height: 170, borderRadius: radius.group, overflow: "hidden" },
  pin: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center", shadowColor: "#000000", shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  mapFallback: { minHeight: 64, borderRadius: radius.group, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  fallbackText: { flex: 1 },
  pressed: { opacity: PRESSED_OPACITY },
});
