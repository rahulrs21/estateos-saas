import { BlurView } from "expo-blur";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { isPropertyId, useProperty } from "@/api/inventory";
import { useActionSheet } from "@/components/ui/action-sheet";
import { PrimaryButton, TintedButton } from "@/components/ui/buttons";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { InventoryPhoto } from "@/features/inventory/inventory-parts";
import { detailRows, placeLine, shareMessage, statusLine } from "@/features/inventory/property-model";
import { FrostedButton, InfoStrip, LocationMap } from "@/features/inventory/property-parts";
import { useColors, useScheme } from "@/theme";
import { hairline, space } from "@/theme/tokens";

const PHOTO_HEIGHT = 360;

/** 10 Property detail (DESIGN_SPEC.md, section 4): read-only, from the company's inventory. */
export default function PropertyDetailScreen() {
  const colors = useColors();
  const scheme = useScheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { propertyId = "" } = useLocalSearchParams<{ propertyId: string }>();
  const { company } = useActiveCompany();
  const detail = useProperty(company.id, propertyId);
  const { show, sheet } = useActionSheet();
  const [photo, setPhoto] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const property = detail.data?.property;
  const location = detail.data?.location ?? null;
  const share = () => { if (property) void Share.share({ message: shareMessage(property) }); };
  const book = () => { if (property) router.push({ pathname: "/book-viewing", params: { propertyId: property.id, title: property.title } }); };
  const refresh = async () => {
    setRefreshing(true);
    try { await detail.refetch(); } finally { setRefreshing(false); }
  };

  const buttons = (
    <View style={[styles.buttons, { top: insets.top + 7 }]} pointerEvents="box-none">
      <FrostedButton symbol="back" label="Back" onPress={() => router.back()} />
      {property ? (
        <View style={styles.right}>
          <FrostedButton symbol="share" label="Share" onPress={share} />
          <FrostedButton
            symbol="more"
            label="More"
            onPress={() => show({
              title: property.reference,
              actions: [
                { label: "Share", onPress: share },
                { label: "Book Viewing", onPress: book },
              ],
            })}
          />
        </View>
      ) : null}
    </View>
  );

  if (!property) {
    const missing = !isPropertyId(propertyId) || (detail.error instanceof ApiError && (detail.error.status === 404 || detail.error.status === 400));
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <View style={[styles.photoArea, { backgroundColor: colors.imagePlaceholder }]} />
        <View style={styles.padded}>
          {missing ? (
            <GroupedSection footer="It may have been removed, or it is not available to you.">
              <ListRow title="This property is unavailable" titleColor="secondaryLabel" />
            </GroupedSection>
          ) : detail.isError ? (
            <GroupedSection footer={detail.error instanceof ApiError ? detail.error.message : "This property did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void detail.refetch(); }} />
            </GroupedSection>
          ) : <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading property" />}
        </View>
        {buttons}
      </View>
    );
  }

  const status = statusLine(property);
  const place = placeLine(property);
  const photos = property.photoIds.length ? property.photoIds : [null];

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 50 + 24 + insets.bottom + 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
      >
        <View style={styles.photoArea}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={event => setPhoto(Math.round(event.nativeEvent.contentOffset.x / width))}
            accessibilityLabel={property.photoIds.length ? `Photos, ${property.photoIds.length}` : "No photo"}
          >
            {photos.map((id, index) => (
              <InventoryPhoto key={id ?? `none-${index}`} mediaId={id} width={width} height={PHOTO_HEIGHT} placeholder="Property photo" />
            ))}
          </ScrollView>
          {property.photoIds.length > 1 ? (
            <View style={styles.counter} pointerEvents="none">
              <Text variant="caption" weight="600" style={styles.counterText}>{`${photo + 1} / ${property.photoIds.length}`}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.heading}>
            <Text variant="footnote" weight="600" color={status.color} style={styles.status}>{status.text}</Text>
            <Text variant="title1" accessibilityRole="header" style={styles.price}>{property.price ?? "Price on request"}</Text>
            <Text variant="body" style={styles.line}>{property.title}</Text>
            {place ? <Text variant="subhead" color="secondaryLabel" style={styles.line}>{place}</Text> : null}
          </View>

          <InfoStrip property={property} />

          <GroupedSection header="DETAILS">
            {detailRows(property).map(row => <ListRow key={row.label} title={row.label} value={row.value} />)}
          </GroupedSection>

          {location ? (
            <View style={styles.section}>
              <Text variant="sectionHeader" color="secondaryLabel" accessibilityRole="header" style={styles.sectionHeader}>LOCATION</Text>
              <LocationMap location={location} place={place} />
              {location.precision === "APPROXIMATE" ? <Text variant="footnote" color="secondaryLabel" style={styles.sectionHeader}>Approximate area; the exact location is not shared.</Text> : null}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + 12, borderTopColor: colors.separator }]}>
        <BlurView intensity={40} tint={scheme === "dark" ? "dark" : "light"} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.tabBarBg }]} />
        <TintedButton title="Share" grow onPress={share} />
        <PrimaryButton title="Book Viewing" onPress={book} style={styles.book} />
      </View>
      {buttons}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  padded: { padding: space.screen },
  photoArea: { height: PHOTO_HEIGHT },
  counter: { position: "absolute", right: 12, bottom: 12, backgroundColor: "rgba(0,0,0,0.45)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  counterText: { color: "#FFFFFF" },
  buttons: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" },
  right: { flexDirection: "row", gap: 10 },
  body: { paddingTop: 18, paddingHorizontal: space.screen, gap: 20 },
  heading: { paddingHorizontal: 4 },
  status: { letterSpacing: 0.52 },
  price: { marginTop: 4, letterSpacing: -0.28 },
  line: { marginTop: 2 },
  section: { gap: 6 },
  sectionHeader: { marginHorizontal: 16 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", gap: 10, paddingTop: 12, paddingHorizontal: 16, borderTopWidth: hairline, overflow: "hidden" },
  book: { flex: 1.6 },
});
