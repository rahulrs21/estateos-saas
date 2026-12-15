import { FlashList } from "@shopify/flash-list";
import { router, Stack, type NativeStackHeaderItem } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, RefreshControl, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useInventory } from "@/api/inventory";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { LargeTitleHeader } from "@/components/ui/large-title-screen";
import { ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { inventoryFilters, inventoryListItems, segmentLabels, STATUS_CHOICES, type InventoryListItem, type StatusChoice } from "@/features/inventory/inventory-model";
import { InventoryHero, InventoryRow } from "@/features/inventory/inventory-parts";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, size, space } from "@/theme/tokens";

const IOS = Platform.OS === "ios";
const VIEWS = ["properties", "listings"] as const;

/** 09 Inventory (DESIGN_SPEC.md, section 4): properties and listings, read-only, with their photos. */
export default function InventoryScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const { show, sheet } = useActionSheet();
  const [segment, setSegment] = useState(0);
  const [status, setStatus] = useState<StatusChoice>("available");
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);

  const filters = useMemo(() => inventoryFilters(VIEWS[segment] ?? "properties", status, search), [segment, status, search]);
  const list = useInventory(company.id, filters);
  const firstPage = list.data?.pages[0];
  const items = useMemo(() => {
    const seen = new Set<string>();
    return inventoryListItems((list.data?.pages.flatMap(page => page.items) ?? []).filter(item => !seen.has(`${item.kind}:${item.id}`) && Boolean(seen.add(`${item.kind}:${item.id}`))));
  }, [list.data]);

  const openProperty = useCallback((propertyId: string) => router.push({ pathname: "/property/[propertyId]", params: { propertyId } }), []);
  const statusLabel = STATUS_CHOICES.find(option => option.key === status)?.label ?? "Available";

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  const renderItem = useCallback(({ item }: { item: InventoryListItem }) => (item.type === "hero"
    ? <View style={styles.heroWrap}><InventoryHero item={item.item} onPress={openProperty} /></View>
    : <InventoryRow item={item.item} first={item.first} last={item.last} onPress={openProperty} />), [openProperty]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <Stack.Screen
        options={IOS ? {
          headerSearchBarOptions: {
            placeholder: "Search ref, project or area",
            hideWhenScrolling: false,
            onChangeText: event => setSearchText(event.nativeEvent.text),
            onCancelButtonPress: () => setSearchText(""),
          },
          unstable_headerLeftItems: () => statusMenu(status, statusLabel, setStatus),
        } : {
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Status, ${statusLabel}`}
              onPress={() => show({ title: "Show", actions: STATUS_CHOICES.map(option => ({ label: option.label, onPress: () => setStatus(option.key) })) })}
              style={({ pressed }) => [styles.statusButton, pressed ? styles.pressed : null]}
            >
              <Text variant="body" color="tint">{statusLabel}</Text>
              <Glyph name="chevronDown" size={12} color={colors.tint} weight="bold" />
            </Pressable>
          ),
        }}
      />
      <FlashList
        data={list.isPending || (list.isError && !items.length) ? [] : items}
        keyExtractor={item => item.key}
        getItemType={item => item.type}
        renderItem={renderItem}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
        ListHeaderComponent={(
          <View style={styles.header}>
            {IOS ? null : <LargeTitleHeader title="Inventory" />}
            {IOS ? null : <SearchField value={searchText} onChangeText={setSearchText} placeholder="Search ref, project or area" accessibilityLabel="Search inventory" />}
            <SegmentedControl values={segmentLabels(firstPage?.counts)} selectedIndex={segment} onChange={setSegment} accessibilityLabel="View" />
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
      {sheet}
    </View>
  );
}

/** iPhone: "Available ⌄" on the left, a native menu that ticks the current status. */
function statusMenu(status: StatusChoice, label: string, setStatus: (value: StatusChoice) => void): NativeStackHeaderItem[] {
  return [{
    type: "menu",
    label,
    icon: { type: "sfSymbol", name: "chevron.down" },
    menu: {
      title: "Show",
      items: STATUS_CHOICES.map(option => ({
        type: "action" as const,
        label: option.label,
        state: option.key === status ? ("on" as const) : ("off" as const),
        onPress: () => setStatus(option.key),
      })),
    },
  }];
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.screen, paddingBottom: 32 },
  header: { gap: 10, paddingTop: IOS ? 8 : 0 },
  heroWrap: { marginTop: 14, marginBottom: 12 },
  statusButton: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: size.touch },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  errorGroup: { paddingTop: 18 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
  pressed: { opacity: PRESSED_OPACITY },
});
