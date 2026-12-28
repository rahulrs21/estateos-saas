import { canonicalUuid } from "@estateos/shared/leads";
import { activeShortlist, shortlistSuggestions } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { DEFAULT_INVENTORY_FILTERS, useInventory } from "@/api/inventory";
import { useLeadProperties, useSaveInterest } from "@/api/lead-properties";
import { useLead } from "@/api/leads";
import { Glyph } from "@/components/ui/glyph";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { ChipButton, FieldBox, FormCard } from "@/components/ui/rich-form";
import { RichSheet } from "@/components/ui/rich-sheet";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { rowLines } from "@/features/inventory/inventory-model";
import { InventoryPhoto, PropertyPhoto } from "@/features/inventory/inventory-parts";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";

/** How many search results show; a longer list is a reason to search more narrowly. */
const RESULTS = 20;

/** Saves available properties to the lead's shortlist: the ones that fit its requirements first, or a search. */
export default function LeadShortlistAddScreen() {
  const { leadId = "" } = useLocalSearchParams<{ leadId: string }>();
  const { company } = useActiveCompany();
  const colors = useColors();
  const lead = useLead(company.id, leadId).data?.lead;
  const properties = useLeadProperties(company.id, leadId);
  const save = useSaveInterest(company.id, leadId);
  const [text, setText] = useState("");
  const search = useDebounced(text.trim());
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const data = properties.data;
  const saved = useMemo(() => new Set(data ? activeShortlist(data).map(item => item.propertyId) : []), [data]);
  // Kept from when the sheet opened, so a saved property stays in its place, marked Saved.
  const [suggestions, setSuggestions] = useState<ReturnType<typeof shortlistSuggestions> | null>(null);
  if (data && !suggestions) setSuggestions(shortlistSuggestions(data));
  const suggesting = !search && Boolean(suggestions?.length);
  const filters = useMemo(() => ({ ...DEFAULT_INVENTORY_FILTERS, search }), [search]);
  const inventory = useInventory(company.id, filters, Boolean(data) && !suggesting);

  const add = (propertyId: string) => {
    if (!data || save.isPending) return;
    setMessage(null);
    setSaving(propertyId);
    save.mutate({ propertyId, status: "SAVED", from: data }, {
      onError: error => setMessage(error instanceof ApiError ? error.message : "The property could not be saved. Try again."),
      onSettled: () => setSaving(null),
    });
  };
  const row = (propertyId: string, title: string, detail: string, photo: ReactNode) => (
    <View key={propertyId} style={styles.row}>
      {photo}
      <View style={styles.flex} accessible accessibilityLabel={[title, detail].filter(Boolean).join(", ")}>
        <Text variant="subhead" weight="600" numberOfLines={2}>{title}</Text>
        {detail ? <Text variant="footnote" color="secondaryLabel" numberOfLines={2}>{detail}</Text> : null}
      </View>
      {saving === propertyId ? (
        <ActivityIndicator color={colors.tint} accessibilityLabel={`Saving ${title}`} />
      ) : saved.has(propertyId) ? (
        <Text variant="subhead" weight="600" color="successText" accessibilityLabel={`${title} is saved`}>Saved</Text>
      ) : (
        <ChipButton label="Save" accessibilityLabel={`Save ${title}`} disabled={save.isPending} onPress={() => add(propertyId)} />
      )}
    </View>
  );

  const found = (inventory.data?.pages.flatMap(page => page.items) ?? []).slice(0, RESULTS);
  const waiting = waitsForInternet(inventory);
  const results = () => {
    if (waiting) return <NoInternet onRetry={() => { void inventory.refetch(); }} />;
    if (inventory.isPending || inventory.isPlaceholderData) return <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading properties" />;
    if (inventory.isError) return <ListRow title="Try Again" subtitle={inventory.error instanceof ApiError ? inventory.error.message : "The properties did not load."} subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void inventory.refetch(); }} />;
    if (!found.length) return <Text variant="subhead" color="secondaryLabel">{search ? "No available properties match this search." : "No available properties yet."}</Text>;
    return found.map(item => {
      const lines = rowLines(item);
      // The inventory writes IDs without dashes, the shortlist with them.
      return row(canonicalUuid(item.propertyId), lines.detail || item.reference, [lines.price, item.reference].filter(Boolean).join(" · "), <InventoryPhoto mediaId={item.coverMediaId} width={56} height={56} radius={14} />);
    });
  };

  return (
    <RichSheet title="Add Property" subtitle={lead ? `To ${lead.name}'s shortlist` : "To the shortlist"} onClose={() => router.back()} message={message} action={{ title: "Done", onPress: () => router.back() }}>
      {data ? (
        <>
          <FieldBox
            label="Search available properties"
            placeholder="Reference, project or area"
            value={text}
            onChangeText={setText}
            autoCorrect={false}
            returnKeyType="search"
            maxLength={120}
            leading={<Glyph name="search" size={16} color={colors.secondaryLabel} />}
          />
          {suggesting ? (
            <FormCard symbol="target" title="Fits the Requirements" footer="Matched by EstateOS from the lead's budget, area and property type.">
              {suggestions!.map(item => row(item.propertyId, item.title, item.detail, <PropertyPhoto propertyId={item.propertyId} width={56} height={56} radius={14} />))}
            </FormCard>
          ) : (
            <FormCard symbol="building" title={search ? "Results" : "Available Properties"} footer={found.length === RESULTS ? `The first ${RESULTS} are shown. Search to narrow them down.` : undefined}>
              {results()}
            </FormCard>
          )}
        </>
      ) : properties.isError ? (
        <FormCard symbol="warning" title="The shortlist did not load">
          <Text variant="subhead" color="secondaryLabel">{properties.error instanceof ApiError ? properties.error.message : "Check your connection and try again."}</Text>
          <View style={styles.retry}><ChipButton label="Try Again" accessibilityLabel="Try again" onPress={() => { void properties.refetch(); }} /></View>
        </FormCard>
      ) : waitsForInternet(properties) ? <NoInternet onRetry={() => { void properties.refetch(); }} /> : <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the shortlist" />}
    </RichSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  retry: { flexDirection: "row" },
});
