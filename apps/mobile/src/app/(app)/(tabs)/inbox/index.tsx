import { FlashList } from "@shopify/flash-list";
import { router, Stack, useLocalSearchParams, type NativeStackHeaderItem } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Platform, RefreshControl, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useInboxList } from "@/api/inbox";
import { HeaderButton } from "@/components/ui/buttons";
import { GroupedSection } from "@/components/ui/grouped-section";
import { LargeTitleHeader } from "@/components/ui/large-title-screen";
import { ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { INBOX_FILTERS, INBOX_SEGMENTS, inboxFilterFrom, inboxRow, inboxView, type InboxFilterView } from "@/features/inbox/inbox-model";
import { InboxRow } from "@/features/inbox/inbox-row";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

const IOS = Platform.OS === "ios";

/** 05 Inbox (DESIGN_SPEC.md, section 4): WhatsApp, email and website conversations, Mail-style, on white. */
export default function InboxScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const filter = inboxFilterFrom(useLocalSearchParams<{ filter?: string }>().filter);
  const [segment, setSegment] = useState(0);
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);

  const filters = useMemo(() => ({ view: inboxView(segment, filter), search }), [segment, filter, search]);
  const list = useInboxList(company.id, filters);
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.conversations) ?? [])
      .filter(conversation => !seen.has(conversation.id) && Boolean(seen.add(conversation.id)))
      .map(conversation => inboxRow(conversation, now));
  }, [list.data, now]);

  const openChat = useCallback((conversationId: string) => router.push({ pathname: "/chat/[conversationId]", params: { conversationId } }), []);
  const setFilter = useCallback((value: InboxFilterView | null) => router.setParams({ filter: value ?? "" }), []);
  const pickSegment = (index: number) => {
    setSegment(index);
    if (filter) setFilter(null);
  };

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  const filterLabel = filter ? INBOX_FILTERS.find(option => option.view === filter)?.label : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <Stack.Screen
        options={IOS ? {
          headerSearchBarOptions: {
            placeholder: "Search",
            hideWhenScrolling: false,
            onChangeText: event => setSearchText(event.nativeEvent.text),
            onCancelButtonPress: () => setSearchText(""),
          },
          unstable_headerLeftItems: () => filterMenu(filter, setFilter),
        } : {
          headerLeft: () => (
            <HeaderButton title="Filter" accessibilityLabel={filterLabel ? `Filter, ${filterLabel}` : "Filter"} onPress={() => router.push({ pathname: "/inbox-filter", params: { current: filter ?? "" } })} />
          ),
        }}
      />
      <FlashList
        data={list.isPending || (list.isError && !rows.length) ? [] : rows}
        keyExtractor={row => row.id}
        renderItem={({ item }) => <InboxRow row={item} onPress={openChat} />}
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
            {IOS ? null : <LargeTitleHeader title="Inbox" />}
            {IOS ? null : <SearchField value={searchText} onChangeText={setSearchText} accessibilityLabel="Search conversations" />}
            <SegmentedControl
              values={INBOX_SEGMENTS.map(option => option.label)}
              selectedIndex={filter ? -1 : segment}
              onChange={pickSegment}
              accessibilityLabel="Queue"
            />
            {filterLabel ? <Text variant="footnote" color="secondaryLabel" style={styles.filterNote}>{filterLabel}</Text> : null}
          </View>
        )}
        ListEmptyComponent={list.isPending ? (
          <View style={styles.state} accessible accessibilityLabel="Loading conversations"><ActivityIndicator color={colors.secondaryLabel} /></View>
        ) : list.isError ? (
          <View style={styles.errorGroup}>
            <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The inbox did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
            </GroupedSection>
          </View>
        ) : (
          <View style={styles.state}>
            <Text variant="title3" color="secondaryLabel">{search || filter || segment > 0 ? "No Results" : "No Conversations"}</Text>
            <Text variant="subhead" color="secondaryLabel" style={styles.center}>
              {search || filter || segment > 0 ? "Try another name, number or filter." : "WhatsApp, email and website enquiries appear here."}
            </Text>
          </View>
        )}
        ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View> : null}
      />
    </View>
  );
}

/** iPhone: "Filter" on the left, a native menu of the inbox's other views. */
function filterMenu(filter: InboxFilterView | null, setFilter: (value: InboxFilterView | null) => void): NativeStackHeaderItem[] {
  return [{
    type: "menu",
    label: "Filter",
    menu: {
      items: [
        { type: "action", label: "No Filter", state: filter ? "off" : "on", onPress: () => setFilter(null) },
        ...INBOX_FILTERS.map(option => ({
          type: "action" as const,
          label: option.label,
          state: filter === option.view ? ("on" as const) : ("off" as const),
          onPress: () => setFilter(option.view),
        })),
      ],
    },
  }];
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: 32 },
  header: { gap: 10, paddingHorizontal: space.screen, paddingTop: IOS ? 8 : 0, paddingBottom: 4 },
  filterNote: { marginHorizontal: space.rowHorizontal },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  errorGroup: { padding: space.screen, paddingTop: 18 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
