import { FlashList } from "@shopify/flash-list";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useInboxList } from "@/api/inbox";
import { useInboxCounts } from "@/api/queries";
import { useActionSheet } from "@/components/ui/action-sheet";
import { useTabBarScroll, useTabBarSpace } from "@/components/ui/floating-tab-bar";
import { GlassTarget } from "@/components/ui/glass-target";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { Text } from "@/components/ui/text";
import { useQuickLook } from "@/components/ui/quick-look";
import { ListSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/states";
import { TintedButton } from "@/components/ui/buttons";
import { useActiveCompany } from "@/features/company/active-company";
import { RecentSearchChips } from "@/features/search/recent-search-chips";
import { useRecentSearches } from "@/features/search/recent-searches";
import { ConversationCard } from "@/features/inbox/conversation-card";
import { conversationQuickActions } from "@/features/inbox/conversation-quick-look";
import { INBOX_FILTERS, INBOX_SEGMENTS, inboxFilterFrom, inboxRow, inboxView, type InboxFilterView, type InboxRowView } from "@/features/inbox/inbox-model";
import { useDebounced } from "@/lib/use-debounced";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/** The pills' counts: Mine and Unassigned come from the inbox counts; All has none. */
const SEGMENT_COUNT = { ALL: null, MINE: "MINE", UNASSIGNED: "UNASSIGNED" } as const;

/**
 * 05 Inbox in the rich look: the deep green header with the unread count, Filter and search, a
 * rounded sheet over it with the All / Mine / Unassigned pills, and each conversation as a card.
 */
export default function InboxScreen() {
  const colors = useColors();
  const tabSpace = useTabBarSpace();
  const onTabBarScroll = useTabBarScroll();
  const { company } = useActiveCompany();
  const { terms: recentTerms, remember, clear: clearRecent } = useRecentSearches(company.id, "inbox");
  const [searchFocused, setSearchFocused] = useState(false);
  const filter = inboxFilterFrom(useLocalSearchParams<{ filter?: string }>().filter);
  const { show, sheet } = useActionSheet();
  const quickLook = useQuickLook();
  const [segment, setSegment] = useState(0);
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);

  const filters = useMemo(() => ({ view: inboxView(segment, filter), search }), [segment, filter, search]);
  const list = useInboxList(company.id, filters);
  // Without internet a new search or filter waits; the last results must not pass for its answer.
  const waiting = waitsForInternet(list);
  const counts = useInboxCounts(company.id).data;
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.conversations) ?? [])
      .filter(conversation => !seen.has(conversation.id) && Boolean(seen.add(conversation.id)))
      .map(conversation => inboxRow(conversation, now));
  }, [list.data, now]);

  const openChat = useCallback((conversationId: string) => { if (search) remember(search); router.push({ pathname: "/chat/[conversationId]", params: { conversationId } }); }, [search, remember]);
  const { open: openQuickLook } = quickLook;
  const peekConversation = useCallback((row: InboxRowView) => openQuickLook({
    preview: <ConversationCard row={row} onPress={() => undefined} />,
    actions: conversationQuickActions(row, openChat),
  }), [openQuickLook, openChat]);
  const setFilter = (value: InboxFilterView | null) => router.setParams({ filter: value ?? "" });
  const pickFilter = () => show({
    title: "Show",
    actions: [{ label: "No Filter", selected: !filter, onPress: () => setFilter(null) }, ...INBOX_FILTERS.map(option => ({ label: option.label, selected: option.view === filter, onPress: () => setFilter(option.view) }))],
  });
  const pickSegment = (index: number) => {
    setSegment(index);
    if (filter) setFilter(null);
  };

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  const renderItem = useCallback(({ item }: { item: InboxRowView }) => (
    <View style={styles.cardGap}><ConversationCard row={item} onPress={openChat} onLongPress={peekConversation} /></View>
  ), [openChat, peekConversation]);

  const filterLabel = filter ? INBOX_FILTERS.find(option => option.view === filter)?.label : null;
  const filtered = Boolean(search || filter || segment > 0);

  return (
    <GlassTarget tab="inbox" style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Inbox"
        subtitle={counts ? (counts.UNREAD ? `${counts.UNREAD.toLocaleString("en-GB")} unread` : "All caught up") : " "}
        actions={<HeroButton symbol="filter" label={filterLabel ? `Filter, ${filterLabel}` : "Filter"} active={Boolean(filter)} onPress={pickFilter} />}
      >
        <HeroSearch
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search name, number or message" accessibilityLabel="Search conversations"
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          onSubmitEditing={() => remember(searchText)}
        />
      </HeroHeader>

      <View style={[styles.sheet, groundStyle(colors)]}>
        <FlashList
          onScroll={onTabBarScroll}
          scrollEventThrottle={16}
          data={waiting || list.isPending || (list.isError && !rows.length) ? [] : rows}
          keyExtractor={row => row.id}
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
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillScroll} contentContainerStyle={styles.pills} accessibilityRole="tablist" accessibilityLabel="Queue">
                {INBOX_SEGMENTS.map((option, index) => {
                  const key = SEGMENT_COUNT[option.view];
                  return (
                    <FilterPill
                      key={option.view}
                      label={option.label}
                      count={key ? counts?.[key] : undefined}
                      selected={!filter && segment === index}
                      onPress={() => pickSegment(index)}
                    />
                  );
                })}
              </ScrollView>
              <OfflineNote query={list} />
              {filterLabel ? <Text variant="footnote" color="secondaryLabel" style={styles.note}>{`Showing: ${filterLabel}`}</Text> : null}
            </View>
          )}
          ListEmptyComponent={waiting ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label="Loading conversations" />
          ) : list.isError ? (
            <View style={styles.errorGroup}>
              <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The inbox did not load."}>
                <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
              </GroupedSection>
            </View>
          ) : (
            <EmptyState
              icon={filtered ? "search" : "bubble"}
              title={filtered ? "No Matching Conversations" : "Inbox Zero"}
              message={filtered ? "Try another name, number or message, or show every conversation." : "WhatsApp, email and website enquiries appear here as they arrive."}
              action={filtered ? <TintedButton title="Show All Conversations" size="inline" onPress={() => { setSearchText(""); setSegment(0); setFilter(null); }} /> : undefined}
            />
          )}
          ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View> : null}
        />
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
  header: { gap: 8, marginBottom: 14 },
  // The pills scroll to the screen edges, not the list's padding, so the last one is not cut off mid-word.
  pillScroll: { marginHorizontal: -space.screen },
  pills: { gap: 8, paddingHorizontal: space.screen },
  note: { marginHorizontal: 4 },
  cardGap: { marginBottom: 10 },
  errorGroup: { paddingTop: 18 },
  footer: { paddingVertical: 20 },
});
