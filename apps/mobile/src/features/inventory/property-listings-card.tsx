import { canAddListing, canEditListing, LISTING_STATUS_LABELS, listingStepLabel, listingSteps, listingStepWarning, type MobileCompany, type MobilePropertyDetail } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useListingStep } from "@/api/inventory-forms";
import { ListRow } from "@/components/ui/list-row";
import { ChipButton } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { ask } from "@/lib/ask";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

import { InfoCard } from "./property-parts";

type Listing = MobilePropertyDetail["listings"][number];

export const addListing = (property: MobilePropertyDetail["property"]) =>
  router.push({ pathname: "/listing-form", params: { propertyId: property.id, title: property.title } });

/** "For rent · AED 120,000 per year · DEMO-L-007" */
export function listingLine({ purpose, price, rentalPeriod, reference }: Listing) {
  const period = rentalPeriod === "MONTHLY" ? " per month" : rentalPeriod === "YEARLY" ? " per year" : "";
  return [purpose === "RENT" ? "For rent" : "For sale", price ? `${price}${period}` : null, reference].filter(Boolean).join(" · ");
}

/**
 * The property's listings and where each one stands. Tapping one offers what the member may do:
 * edit it, or take its next step (submit, approve, activate, pause, close, archive).
 */
export function PropertyListingsCard({ companyId, role, detail, show }: {
  companyId: string; role: MobileCompany["role"]; detail: MobilePropertyDetail;
  show: (request: { title: string; actions: { label: string; destructive?: boolean; onPress: () => void }[] }) => void;
}) {
  const colors = useColors();
  const toast = useToast();
  const step = useListingStep(companyId);
  const { listings, property } = detail;
  const mayAdd = canAddListing(role);

  const take = (listing: Listing, to: string) => step.mutate({ listingId: listing.id, from: listing.status, to }, {
    onSuccess: () => toast(`Listing is now ${(LISTING_STATUS_LABELS[to as Listing["status"]] ?? to).toLowerCase()}`),
    onError: error => toast(error instanceof ApiError ? error.message : "The status could not be changed. Try again.", "error"),
  });
  const actionsFor = (listing: Listing) => [
    ...(canEditListing(role, listing.status) ? [{ label: "Edit Listing", onPress: () => router.push({ pathname: "/listing-form", params: { listingId: listing.id } }) }] : []),
    ...listingSteps(role, listing.status).map(to => {
      const warning = listingStepWarning(to);
      const label = listingStepLabel(listing.status, to);
      return {
        label, destructive: Boolean(warning),
        onPress: () => {
          if (!warning) { take(listing, to); return; }
          ask(`${label} this listing?`, warning, [{ text: "Cancel", style: "cancel" }, { text: label, style: "destructive", main: true, onPress: () => take(listing, to) }]);
        },
      };
    }),
  ];

  return (
    <InfoCard symbol="flag" title="Listings">
      {listings.length ? (
        <View style={styles.rows}>
          {listings.map(listing => {
            const actions = actionsFor(listing);
            const moving = step.isPending && step.variables?.listingId === listing.id;
            const status = LISTING_STATUS_LABELS[listing.status];
            return (
              <ListRow
                key={listing.id}
                title={listing.title}
                titleWeight="600"
                subtitle={listingLine(listing)}
                subtitleVariant="footnote"
                subtitleLines={2}
                accessibilityLabel={`${listing.title}, ${status}, ${listingLine(listing)}`}
                accessory={actions.length ? undefined : "none"}
                trailing={moving ? <ActivityIndicator color={colors.tint} accessibilityLabel="Changing the status" /> : <Text variant="footnote" weight="600" color={listing.status === "ACTIVE" ? "successText" : "secondaryLabel"}>{status}</Text>}
                onPress={actions.length ? () => { if (!step.isPending) show({ title: `${listing.reference} · ${status}`, actions }); } : undefined}
              />
            );
          })}
        </View>
      ) : <Text variant="subhead" color="secondaryLabel">{role === "AGENT" ? "None assigned to you." : "This property has no listings yet."}</Text>}
      {mayAdd ? <View style={styles.start}><ChipButton label="Add Listing" accessibilityLabel="Add a listing for this property" onPress={() => addListing(property)} /></View> : null}
    </InfoCard>
  );
}

const styles = StyleSheet.create({
  /** The rows bring their own side padding; the card has it already. */
  rows: { marginHorizontal: -space.rowHorizontal },
  start: { alignItems: "flex-start" },
});
