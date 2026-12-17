import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useInventory } from "@/api/inventory";
import { useActionSheet } from "@/components/ui/action-sheet";
import { useTabBarScroll, useTabBarSpace } from "@/components/ui/floating-tab-bar";
import { GlassTarget } from "@/components/ui/glass-target";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { FilterPill } from "@/components/ui/pill";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { inventoryFilters, inventoryListItems, STATUS_CHOICES, type InventoryListItem, type StatusChoice } from "@/features/inventory/inventory-model";
import { InventoryHero, InventoryRow } from "@/features/inventory/inventory-parts";
import { countOf } from "@/lib/count";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const VIEWS = [{ view: "properties", label: "Properties" }, { view: "listings", label: "Listings" }] as const;

/**
 * 09 Inventory in the rich look: the green header with the counts, a status filter and search; a
 * rounded sheet with the Properties / Listings pills, the first result as a large photo card and
 * the rest as soft cards. Read-only.
 */
export default function InventoryScreen() {
  const colors = useColors();
  const tabSpace = useTabBarSpace();
  const onTabBarScroll = useTabBarScroll();
  const { company } = useActiveCompany();
  const { show, sheet } = useActionSheet();
  const [segment, setSegment] = useState(0);
  const [status, setStatus] = useState<StatusChoice>("available");
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);

  const filters = useMemo(() => inventoryFilters(VIEWS[segment]?.view ?? "properties", status, search), [segment, status, search]);
  const list = useInventory(company.id, filters);
  const counts = list.data?.pages[0]?.counts;
  const items = useMemo(() => {
    const seen = new Set<string>();
    return inventoryListItems((list.data?.pages.flatMap(page => page.items) ?? []).filter(item => !seen.has(`${item.kind}:${item.id}`) && Boolean(seen.add(`${item.kind}:${item.id}`))));
  }, [list.data]);

  const openProperty = useCallback((propertyId: string) => router.push({ pathname: "/property/[propertyId]", params: { propertyId } }), []);
  const statusLabel = STATUS_CHOICES.find(option => option.key === status)?.label ?? "Available";
  const pickStatus = () => show({ title: "Show", actions: STATUS_CHOICES.map(option => ({ label: option.label, onPress: () => setStatus(option.key) })) });

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  const renderItem = useCallback(({ item }: { item: InventoryListItem }) => (item.type === "hero"
    ? <View style={styles.heroWrap}><InventoryHero item={item.item} onPress={openProperty} /></View>
    : <View style={styles.cardGap}><InventoryRow item={item.item} onPress={openProperty} /></View>), [openProperty]);

  return (
    <GlassTarget tab="inventory" style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Inventory"
        subtitle={counts ? `${countOf(counts.properties, "property", "properties")} · ${countOf(counts.listings, "listing")}` : " "}
        actions={<><HeroButton symbol="building" label="Projects and developers" onPress={() => router.push("/projects")} /><HeroButton symbol="filter" label={`Status, ${statusLabel}`} active={status !== "available"} onPress={pickStatus} /></>}
      >
        <HeroSearch value={searchText} onChangeText={setSearchText} placeholder="Search ref, project or area" accessibilityLabel="Search inventory" />
      </HeroHeader>

      <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>
        <FlashList
          onScroll={onTabBarScroll}
          scrollEventThrottle={16}
          data={list.isPending || (list.isError && !items.length) ? [] : items}
          keyExtractor={item => item.key}
          getItemType={item => item.type}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ ...styles.content, paddingBottom: 32 + tabSpace }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={(
            <View style={styles.header}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillScroll} contentContainerStyle={styles.pills} accessibilityRole="tablist" accessibilityLabel="View">
                {VIEWS.map((option, index) => (
                  <FilterPill key={option.view} label={option.label} count={counts?.[option.view]} selected={segment === index} onPress={() => setSegment(index)} />
                ))}
              </ScrollView>
              <Text variant="footnote" color="secondaryLabel" style={styles.note}>{`Showing: ${statusLabel}`}</Text>
            </View>
          )}
          ListEmptyComponent={list.isPending ? (
            <View style={styles.state} accessible accessibilityLabel="Loading inventory"><ActivityIndicator color={colors.secondaryLabel} /></View>
          ) : list.isError ? (
            <View style={styles.errorGroup}>
              <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The inventory did not load."}>
                <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
              </GroupedSection>
            </View>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{search || status !== "available" ? "No Results" : segment === 0 ? "No Properties" : "No Listings"}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>
                {search ? "Try another reference, project or area." : "Properties and listings are added on the EstateOS web app."}
              </Text>
            </View>
          )}
          ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View> : null}
        />
      </View>
      {sheet}
    </GlassTarget>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  content: { paddingHorizontal: space.screen, paddingTop: 18, paddingBottom: 32 },
  header: { gap: 8 },
  // The pills scroll to the screen edges, not the list's padding, so the last one is not cut off mid-word.
  pillScroll: { marginHorizontal: -space.screen },
  pills: { gap: 8, paddingHorizontal: space.screen },
  note: { marginHorizontal: 4 },
  heroWrap: { marginTop: 14, marginBottom: 12 },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  errorGroup: { paddingTop: 18 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
