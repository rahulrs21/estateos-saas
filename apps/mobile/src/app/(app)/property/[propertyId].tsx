import { canAddListing, canManageInventory } from "@estateos/shared/mobile";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePropertyDeals } from "@/api/deals";
import { isPropertyId, useProperty, usePropertyLeads } from "@/api/inventory";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Glyph } from "@/components/ui/glyph";
import { GradientButton } from "@/components/ui/gradient-button";
import { LoadProblem } from "@/components/ui/load-problem";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { DetailSkeleton } from "@/components/ui/skeleton";
import { writeAbout } from "@/features/ai-content/open";
import { useActiveCompany } from "@/features/company/active-company";
import { askAbout } from "@/features/copilot/ask-subject";
import { AddPhotosButton } from "@/features/inventory/add-photos";
import { InventoryPhoto } from "@/features/inventory/inventory-parts";
import { PropertyLeadsCard } from "@/features/inventory/property-leads-card";
import { PropertyDealsCard } from "@/features/deals/deal-cards";
import { addListing, PropertyListingsCard } from "@/features/inventory/property-listings-card";
import { detailRows, placeLine, shareMessage, statusLine } from "@/features/inventory/property-model";
import { FrostedButton, FrostedGroup, InfoCard, InfoRow, InfoStrip, LocationMap } from "@/features/inventory/property-parts";
import { groundStyle, useColors, useScheme, useSolidColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const PHOTO_HEIGHT = 380;

/**
 * 10 Property detail in the rich look: the photos run to the top with frosted buttons, a rounded
 * sheet slides over them with the status, price and place, mint fact tiles, and Details and
 * Location cards; a white bottom panel holds Share and Book Viewing. Owners and administrators
 * can add photos and edit the property; its listings are added, edited and moved on from their card.
 */
export default function PropertyDetailScreen() {
  const colors = useColors();
  const dark = useScheme() === "dark";
  // The bar floats over the scrolling details, so it stays solid in Liquid Glass.
  const solid = useSolidColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { propertyId = "" } = useLocalSearchParams<{ propertyId: string }>();
  const { company } = useActiveCompany();
  const detail = useProperty(company.id, propertyId);
  const leads = usePropertyLeads(company.id, propertyId, Boolean(detail.data));
  const deals = usePropertyDeals(company.id, propertyId, Boolean(detail.data));
  const { show, sheet } = useActionSheet();
  const [photo, setPhoto] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const property = detail.data?.property;
  const location = detail.data?.location ?? null;
  const share = () => { if (property) void Share.share({ message: shareMessage(property) }); };
  const book = () => { if (property) router.push({ pathname: "/book-viewing", params: { propertyId: property.id, title: property.title } }); };
  const refresh = async () => {
    setRefreshing(true);
    try { await Promise.all([detail.refetch(), leads.refetch(), deals.refetch()]); } finally { setRefreshing(false); }
  };

  const buttons = (
    <View style={[styles.buttons, { top: insets.top + 7 }]} pointerEvents="box-none">
      <FrostedButton symbol="back" label="Back" onPress={() => router.back()} />
      {property ? (
        <FrostedGroup>
          <FrostedButton symbol="sparkles" label="Ask AI about this property" onPress={() => askAbout("property", property.reference)} />
          <FrostedButton symbol="share" label="Share" onPress={share} />
          <FrostedButton
            symbol="more"
            label="More"
            onPress={() => show({
              title: property.reference,
              actions: [
                ...(canManageInventory(company.role) ? [{ label: "Edit Property", onPress: () => router.push({ pathname: "/property-form", params: { propertyId: property.id } }) }] : []),
                ...(canAddListing(company.role) ? [{ label: "Add Listing", onPress: () => addListing(property) }] : []),
                { label: "Share", onPress: share },
                { label: "Book Viewing", onPress: book },
                { label: "Write with AI", onPress: () => writeAbout("PROPERTY_DESCRIPTION", "LISTING_DESCRIPTION", "property", property.id) },
              ],
            })}
          />
        </FrostedGroup>
      ) : null}
    </View>
  );

  if (!property) {
    const missing = !isPropertyId(propertyId);
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <View style={[styles.photoArea, { backgroundColor: colors.imagePlaceholder }]} />
        <View style={[styles.sheet, styles.padded, groundStyle(colors)]}>
          {missing || detail.isError ? (
            <LoadProblem record="property" missing={missing} error={detail.error} onRetry={() => { void detail.refetch(); }} />
          ) : waitsForInternet(detail) ? <NoInternet onRetry={() => { void detail.refetch(); }} /> : <DetailSkeleton label="Loading property" />}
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
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={refreshing && detail.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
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
          <LinearGradient colors={["rgba(0,0,0,0.35)", "rgba(0,0,0,0)"]} style={[styles.topShade, { height: insets.top + 70 }]} pointerEvents="none" />
          <AddPhotosButton companyId={company.id} role={company.role} propertyId={property.id} style={styles.addPhotos} />
          {property.photoIds.length > 1 ? (
            <View style={styles.counter} pointerEvents="none">
              <Text variant="caption" weight="600" style={styles.counterText}>{`${photo + 1} / ${property.photoIds.length}`}</Text>
            </View>
          ) : null}
        </View>

        <View style={[styles.sheet, styles.body, groundStyle(colors), { paddingBottom: 56 + 24 + insets.bottom + 32 }]}>
          <OfflineNote query={detail} />
          <View style={styles.heading}>
            <View style={[styles.statusPill, { backgroundColor: tinted(colors[status.color], dark) }]}>
              <Text variant="caption" weight="700" color={status.color} style={styles.status}>{status.text}</Text>
            </View>
            <Text variant="title1" weight="700" accessibilityRole="header" style={styles.price}>{property.price ?? "Price on request"}</Text>
            <Text variant="headline" style={styles.line}>{property.title}</Text>
            {place ? (
              <View style={styles.placeRow}>
                <Glyph name="map" size={14} color={colors.tint} />
                <Text variant="subhead" color="secondaryLabel" style={styles.shrink}>{place}</Text>
              </View>
            ) : null}
          </View>

          <InfoStrip property={property} />

          <InfoCard symbol="doc" title="Details">
            <View>
              {detailRows(property).map((row, index) => <InfoRow key={row.label} label={row.label} value={row.value} first={index === 0} />)}
            </View>
          </InfoCard>

          <PropertyListingsCard companyId={company.id} role={company.role} detail={detail.data!} show={show} />

          <PropertyDealsCard deals={deals.data?.deals} />

          <PropertyLeadsCard query={leads} />

          {location ? (
            <InfoCard symbol="map" title="Location">
              <LocationMap location={location} place={place} />
              {location.precision === "APPROXIMATE" ? <Text variant="footnote" color="secondaryLabel">Approximate area; the exact location is not shared.</Text> : null}
            </InfoCard>
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + 12, backgroundColor: solid.surface }, dark ? null : styles.barShadow]}>
        <PressScale accessibilityRole="button" accessibilityLabel="Share" onPress={share} style={[styles.shareButton, { backgroundColor: colors.circleFill }]}>
          <Glyph name="share" size={20} color={colors.tint} weight="semibold" />
        </PressScale>
        <GradientButton title="Book Viewing" onPress={book} style={styles.book} />
      </View>
      {buttons}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  padded: { padding: space.screen, paddingTop: 24 },
  // The sheet reaches the end of the page, so its ground (Liquid Glass) never stops short.
  page: { flexGrow: 1 },
  sheet: { flexGrow: 1, marginTop: -28, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderCurve: "continuous" },
  topShade: { position: "absolute", top: 0, left: 0, right: 0 },
  shrink: { flexShrink: 1 },
  photoArea: { height: PHOTO_HEIGHT },
  counter: { position: "absolute", right: 14, bottom: 40, backgroundColor: "rgba(0,0,0,0.45)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  addPhotos: { position: "absolute", left: 14, bottom: 40 },
  counterText: { color: "#FFFFFF" },
  buttons: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" },
  body: { paddingTop: 22, paddingHorizontal: space.screen, gap: 14 },
  heading: { paddingHorizontal: 4, alignItems: "flex-start", marginBottom: 4 },
  statusPill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  status: { letterSpacing: 0.52 },
  price: { marginTop: 8, letterSpacing: -0.28 },
  line: { marginTop: 2 },
  placeRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 14, paddingHorizontal: 16, borderTopLeftRadius: radius.richCard, borderTopRightRadius: radius.richCard, borderCurve: "continuous" },
  barShadow: { shadowColor: "#102A34", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: -4 }, elevation: 8 },
  shareButton: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  book: { flex: 1 },
});

/** A status colour at low opacity, for its pill's fill. */
function tinted(hex: string, dark: boolean) {
  return hex.startsWith("#") ? `${hex}${dark ? "33" : "1A"}` : "transparent";
}
