import type { MobileConversationSummary } from "@estateos/shared/mobile";
import { radius, spacing, typography } from "@estateos/shared/tokens";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useInboxList, type InboxFilters, type MobileInboxView } from "@/api/inbox";
import { useInboxCounts } from "@/api/queries";
import { Button } from "@/design/button";
import { FilterChip } from "@/design/chip";
import { Icon } from "@/design/icon";
import { EmptyState, ErrorState, OfflineBanner } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { ConversationRow } from "@/features/inbox/conversation-row";
import { LeadRowSkeleton } from "@/features/leads/lead-row";

const VIEWS: { view: MobileInboxView; label: string; count?: "UNREAD" | "MINE" | "UNASSIGNED" }[] = [
  { view: "ALL", label: "All" },
  { view: "UNREAD", label: "Unread", count: "UNREAD" },
  { view: "MINE", label: "Mine", count: "MINE" },
  { view: "UNASSIGNED", label: "Unassigned", count: "UNASSIGNED" },
];

const EMPTY: Record<MobileInboxView, { title: string; message: string }> = {
  ALL: { title: "No conversations yet", message: "WhatsApp, email and website enquiries you can see appear here." },
  UNREAD: { title: "All caught up", message: "No unread conversations." },
  MINE: { title: "Nothing assigned to you", message: "Conversations assigned to you appear here." },
  UNASSIGNED: { title: "No unassigned conversations", message: "New conversations waiting for an owner appear here." },
};

function useDebounced<T>(value: T, delayMs = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export default function InboxScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const [view, setView] = useState<MobileInboxView>("ALL");
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const filters = useMemo<InboxFilters>(() => ({ view, search }), [view, search]);
  const list = useInboxList(company.id, filters);
  const counts = useInboxCounts(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);

  const conversations = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.conversations) ?? []).filter(item => !seen.has(item.id) && Boolean(seen.add(item.id)));
  }, [list.data]);

  const open = useCallback((id: string) => router.push({ pathname: "/inbox/[conversationId]", params: { conversationId: id } }), []);
  const renderItem = useCallback(({ item }: { item: MobileConversationSummary }) => <ConversationRow conversation={item} onPress={open} now={now} />, [open, now]);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([list.refetch(), counts.refetch()]);
    setRefreshing(false);
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header" style={styles.title}>Inbox</Text>
        <View style={[styles.search, { backgroundColor: colors.muted }]}>
          <Icon name="search" size={18} color={colors.mutedForeground} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search names, numbers and messages"
            placeholderTextColor={colors.mutedForeground}
            selectionColor={colors.primary}
            accessibilityLabel="Search conversations"
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            maxLength={100}
            maxFontSizeMultiplier={1.4}
            style={[styles.searchInput, { color: colors.foreground }]}
          />
          {searchText ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setSearchText("")}>
              <Icon name="clear" size={18} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {VIEWS.map(item => {
            const count = item.count ? counts.data?.[item.count] : undefined;
            return <FilterChip key={item.view} label={count ? `${item.label} ${count > 99 ? "99+" : count}` : item.label} selected={view === item.view} onPress={() => setView(item.view)} />;
          })}
        </ScrollView>
      </View>

      <View style={styles.banner}><OfflineBanner /></View>

      {list.isPending ? (
        <View>{Array.from({ length: 8 }, (_, index) => <LeadRowSkeleton key={index} />)}</View>
      ) : list.isError && !conversations.length ? (
        <ErrorState message={list.error instanceof ApiError ? list.error.message : "The inbox did not load."} onRetry={() => list.refetch()} retrying={list.isRefetching} />
      ) : (
        <FlashList
          data={conversations}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          ItemSeparatorComponent={Separator}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
          contentContainerStyle={{ paddingBottom: spacing[10] }}
          ListHeaderComponent={list.isPlaceholderData ? <View style={styles.footer}><ActivityIndicator color={colors.primary} /></View> : null}
          ListEmptyComponent={
            search ? (
              <EmptyState icon="search" title="No matching conversations" message="Try another name, number or word." action={<Button title="Clear search" variant="secondary" block={false} onPress={() => setSearchText("")} />} />
            ) : (
              <EmptyState icon="inbox" title={EMPTY[view].title} message={EMPTY[view].message} />
            )
          }
          ListFooterComponent={
            list.isFetchingNextPage ? <View style={styles.footer}><ActivityIndicator color={colors.primary} /></View>
              : list.isFetchNextPageError ? <View style={styles.footer}><Button title="Load more" variant="secondary" block={false} onPress={() => list.fetchNextPage()} /></View>
                : null
          }
        />
      )}
    </View>
  );
}

function Separator() {
  const { colors } = useTheme();
  return <View style={[styles.separator, { backgroundColor: colors.border }]} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { gap: spacing[3], paddingTop: spacing[3], paddingBottom: spacing[2] },
  title: { paddingHorizontal: spacing[5] },
  search: { flexDirection: "row", alignItems: "center", gap: spacing[2], marginHorizontal: spacing[4], paddingHorizontal: spacing[3], borderRadius: radius.lg, minHeight: 44 },
  searchInput: { ...typography.body, flex: 1, paddingVertical: spacing[2] },
  chips: { gap: spacing[2], paddingHorizontal: spacing[4] },
  separator: { height: StyleSheet.hairlineWidth, marginStart: spacing[4] + 44 + spacing[3] },
  footer: { paddingVertical: spacing[4], alignItems: "center" },
  banner: { paddingHorizontal: spacing[4] },
});
