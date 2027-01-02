import { DEAL_DUE_LABELS, DEAL_STATUS_LABELS, DEAL_STATUSES, DEAL_TYPE_LABELS, DEAL_TYPES } from "@estateos/shared/deals";
import { DEAL_DUES, NO_DEAL_FILTERS, type DealListFilters, type MobileDeal } from "@estateos/shared/mobile";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useDeals } from "@/api/deals";
import { useActionSheet } from "@/components/ui/action-sheet";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill, MenuPill } from "@/components/ui/pill";
import { SearchField } from "@/components/ui/search-field";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { DealRow } from "@/features/deals/deal-row";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const SEARCH_DELAY_MS = 300;
const renderDeal = ({ item }: { item: MobileDeal }) => <View style={styles.cardGap}><RichCard><DealRow deal={item} /></RichCard></View>;

/** The deals this member may see: the company's for owners and administrators, otherwise their own and those they share in. */
export default function DealsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const { show, sheet } = useActionSheet();
  const [filters, setFilters] = useState<DealListFilters>(NO_DEAL_FILTERS);
  const [typed, setTyped] = useState("");
  const list = useDeals(company.id, useDeferredValue(filters));
  const [refreshing, setRefreshing] = useState(false);
  const set = (change: Partial<DealListFilters>) => setFilters(current => ({ ...current, ...change }));

  useEffect(() => {
    const timer = setTimeout(() => setFilters(current => (current.search === typed.trim() ? current : { ...current, search: typed.trim() })), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const deals = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.deals) ?? []).filter(deal => !seen.has(deal.id) && Boolean(seen.add(deal.id)));
  }, [list.data]);
  const total = list.data?.pages[0]?.total;
  const narrowed = Boolean(filters.search || filters.type || filters.due);
  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Deals" subtitle={total === undefined ? "From offer to handover" : total === 1 ? "1 deal" : `${total} deals`} onBack={() => router.back()} />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <View style={styles.filters}>
          <SearchField value={typed} onChangeText={setTyped} placeholder="Search client or property" accessibilityLabel="Search deals" />
          <View style={styles.pills}>
            {DEAL_STATUSES.map(status => <FilterPill key={status} label={DEAL_STATUS_LABELS[status]} selected={filters.status === status} onPress={() => set({ status, ...(status === "OPEN" ? {} : { due: "" }) })} />)}
            <MenuPill
              name="Type"
              value={filters.type ? DEAL_TYPE_LABELS[filters.type] : null}
              onPress={() => show({ title: "Kind of deal", actions: [
                { label: "All kinds", selected: !filters.type, onPress: () => set({ type: "" }) },
                ...DEAL_TYPES.map(type => ({ label: DEAL_TYPE_LABELS[type], selected: filters.type === type, onPress: () => set({ type }) })),
              ] })}
            />
            <MenuPill
              name="Due"
              value={filters.due ? DEAL_DUE_LABELS[filters.due] : null}
              onPress={() => show({ title: "Open deals", actions: [
                { label: "All open deals", selected: !filters.due, onPress: () => set({ due: "", status: "OPEN" }) },
                ...DEAL_DUES.map(due => ({ label: DEAL_DUE_LABELS[due], selected: filters.due === due, onPress: () => set({ due, status: "OPEN" }) })),
              ] })}
            />
          </View>
        </View>
        <FlashList
          data={deals}
          keyExtractor={deal => deal.id}
          renderItem={renderDeal}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={<OfflineNote query={list} />}
          ListEmptyComponent={waitsForInternet(list) ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label="Loading deals" />
          ) : list.isError ? (
            <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The deals did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
            </GroupedSection>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{narrowed ? "No Matching Deals" : filters.status === "WON" ? "No Won Deals" : filters.status === "LOST" ? "None Fell Through" : "No Open Deals"}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>{narrowed ? "Try another search or filter." : "Open a lead and tap Create Deal when the client makes an offer."}</Text>
            </View>
          )}
          ListFooterComponent={list.isFetchingNextPage ? (
            <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
          ) : list.isError && deals.length ? (
            <GroupedSection footer="The list could not be updated.">
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch()); }} />
            </GroupedSection>
          ) : null}
        />
      </View>
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  filters: { gap: 12, paddingHorizontal: space.screen, paddingTop: 16, paddingBottom: 10 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  content: { paddingHorizontal: space.screen, paddingTop: 4 },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
