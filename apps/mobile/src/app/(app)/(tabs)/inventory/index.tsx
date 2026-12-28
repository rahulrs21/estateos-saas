import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { canManageInventory, type MobileInventoryItem } from "@estateos/shared/mobile";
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
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { ChipButton } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useQuickLook } from "@/components/ui/quick-look";
import { ListSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/states";
import { TintedButton } from "@/components/ui/buttons";
import { useActiveCompany } from "@/features/company/active-company";
import { RecentSearchChips } from "@/features/search/recent-search-chips";
import { useRecentSearches } from "@/features/search/recent-searches";
import { emptyInventory, INVENTORY_CLOSED, inventoryFilters, inventoryListItems, isForbidden, STATUS_CHOICES, type InventoryListItem, type StatusChoice } from "@/features/inventory/inventory-model";
import { InventoryMap } from "@/features/inventory/inventory-map";
import { InventoryHero, InventoryRow } from "@/features/inventory/inventory-parts";
import { inventoryQuickActions } from "@/features/inventory/inventory-quick-look";
import { countOf } from "@/lib/count";
import { useDebounced } from "@/lib/use-debounced";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const VIEWS = [{ view: "properties", label: "Properties" }, { view: "listings", label: "Listings" }] as const;

/**
 * 09 Inventory in the rich look: the green header with the counts, a status filter and search; a
 * rounded sheet with the Properties / Listings pills, the first result as a large photo card and
 * the rest as soft cards. Owners and administrators can add a property.
 */
export default function InventoryScreen() {
  const colors = useColors();
  const tabSpace = useTabBarSpace();
  const onTabBarScroll = useTabBarScroll();
  const { company } = useActiveCompany();
  const { terms: recentTerms, remember, clear: clearRecent } = useRecentSearches(company.id, "inventory");
  const [searchFocused, setSearchFocused] = useState(false);
  const { show, sheet } = useActionSheet();
  const quickLook = useQuickLook();
  const [segment, setSegment] = useState(0);
  const [status, setStatus] = useState<StatusChoice>("available");
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);
  const [onMap, setOnMap] = useState(false);

  const filters = useMemo(() => inventoryFilters(VIEWS[segment]?.view ?? "properties", status, search), [segment, status, search]);
  const list = useInventory(company.id, filters);
  // Without internet a new search or filter waits; the last results must not pass for its answer.
  const waiting = waitsForInternet(list);
  const counts = waiting ? undefined : list.data?.pages[0]?.counts;
  const items = useMemo(() => {
    const seen = new Set<string>();
    return inventoryListItems((list.data?.pages.flatMap(page => page.items) ?? []).filter(item => !seen.has(`${item.kind}:${item.id}`) && Boolean(seen.add(`${item.kind}:${item.id}`))));
  }, [list.data]);

  const openProperty = useCallback((propertyId: string) => { if (search) remember(search); router.push({ pathname: "/property/[propertyId]", params: { propertyId } }); }, [search, remember]);
  const { open: openQuickLook } = quickLook;
  const peekItem = useCallback((item: MobileInventoryItem) => openQuickLook({
    preview: <InventoryRow item={item} onPress={() => undefined} />,
    actions: inventoryQuickActions(item, openProperty),
  }), [openQuickLook, openProperty]);
  const statusLabel = STATUS_CHOICES.find(option => option.key === status)?.label ?? "Available";
  const pickStatus = () => show({ title: "Show", actions: STATUS_CHOICES.map(option => ({ label: option.label, selected: option.key === status, onPress: () => setStatus(option.key) })) });

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  const renderItem = useCallback(({ item }: { item: InventoryListItem }) => (item.type === "hero"
    ? <View style={styles.heroWrap}><InventoryHero item={item.item} onPress={openProperty} onLongPress={peekItem} /></View>
    : <View style={styles.cardGap}><InventoryRow item={item.item} onPress={openProperty} onLongPress={peekItem} /></View>), [openProperty, peekItem]);

  /** The same words for an empty list and an empty map. */
  const nothing = search || status !== "available"
    ? { title: "Nothing Matches", message: "Try another reference, project or area, or show everything available." }
    : { title: segment === 0 ? "No Properties Yet" : "No Listings Yet", message: emptyInventory(company.role) };
  const views = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={onMap ? null : styles.pillScroll} contentContainerStyle={styles.pills} accessibilityRole="tablist" accessibilityLabel="View">
      {VIEWS.map((option, index) => (
        <FilterPill key={option.view} label={option.label} count={counts?.[option.view]} selected={segment === index} onPress={() => setSegment(index)} />
      ))}
    </ScrollView>
  );

  return (
    <GlassTarget tab="inventory" style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Inventory"
        subtitle={counts ? `${countOf(counts.properties, "property", "properties")} · ${countOf(counts.listings, "listing")}` : " "}
        actions={<><HeroButton symbol="map" label={onMap ? "Show list" : "Show map"} active={onMap} onPress={() => setOnMap(current => !current)} /><HeroButton symbol="building" label="Projects and developers" onPress={() => router.push("/projects")} /><HeroButton symbol="filter" label={`Status, ${statusLabel}`} active={status !== "available"} onPress={pickStatus} /></>}
      >
        <HeroSearch
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search ref, project or area" accessibilityLabel="Search inventory"
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          onSubmitEditing={() => remember(searchText)}
        />
      </HeroHeader>

      <View style={[styles.sheet, groundStyle(colors)]}>
        {onMap ? <InventoryMap companyId={company.id} filters={filters} onOpen={openProperty} onPeek={peekItem} onShowList={() => setOnMap(false)} nothing={nothing}>{views}</InventoryMap> : <FlashList
          onScroll={onTabBarScroll}
          scrollEventThrottle={16}
          data={waiting || list.isPending || (list.isError && !items.length) ? [] : items}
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
          refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={(
            <View style={styles.header}>
              {searchFocused && !searchText ? <RecentSearchChips terms={recentTerms} onPick={setSearchText} onClear={clearRecent} /> : null}
              {views}
              <OfflineNote query={list} />
              <View style={styles.noteRow}>
                <Text variant="footnote" color="secondaryLabel" style={styles.note}>{`Showing: ${statusLabel}`}</Text>
                {canManageInventory(company.role) ? <ChipButton label="Add Property" accessibilityLabel="Add a property" onPress={() => router.push("/property-form")} /> : null}
              </View>
            </View>
          )}
          ListEmptyComponent={waiting ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label="Loading inventory" kind="photo" count={3} />
          ) : isForbidden(list.error) ? (
            <EmptyState icon="building" title="Not Available" message={INVENTORY_CLOSED} />
          ) : list.isError ? (
            <View style={styles.errorGroup}>
              <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The inventory did not load."}>
                <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
              </GroupedSection>
            </View>
          ) : (
            <EmptyState
              icon={search || status !== "available" ? "search" : "building"}
              title={nothing.title}
              message={nothing.message}
              action={search || status !== "available" ? <TintedButton title="Show Available" size="inline" onPress={() => { setSearchText(""); setStatus("available"); }} /> : undefined}
            />
          )}
          ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View> : null}
        />}
      </View>
      {sheet}
      {quickLook.sheet}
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
  noteRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  note: { marginHorizontal: 4 },
  heroWrap: { marginTop: 14, marginBottom: 12 },
  cardGap: { marginBottom: 10 },
  errorGroup: { paddingTop: 18 },
  footer: { paddingVertical: 20 },
});
