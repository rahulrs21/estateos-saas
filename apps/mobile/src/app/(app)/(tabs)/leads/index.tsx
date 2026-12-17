import { FlashList } from "@shopify/flash-list";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useLeadList } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { useTabBarScroll, useTabBarSpace } from "@/components/ui/floating-tab-bar";
import { GlassTarget } from "@/components/ui/glass-target";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader, HeroSearch } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { FilterPill } from "@/components/ui/pill";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { LeadCard } from "@/features/leads/lead-card";
import { LEAD_QUICK_FILTERS, LEAD_SEGMENTS, leadFilters, leadListItems, quickFilterFrom, type LeadListItem, type LeadQuickFilter } from "@/features/leads/leads-model";
import { countOf } from "@/lib/count";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

/**
 * 02 Leads in the rich look: the deep green header with search, a rounded sheet over it with the
 * stage pills, and each lead as its own card, grouped by the month it came in.
 */
export default function LeadsScreen() {
  const colors = useColors();
  const tabSpace = useTabBarSpace();
  const onTabBarScroll = useTabBarScroll();
  const { company } = useActiveCompany();
  const quick = quickFilterFrom(useLocalSearchParams<{ filter?: string }>().filter);
  const { show, sheet } = useActionSheet();
  const [segment, setSegment] = useState(0);
  const [searchText, setSearchText] = useState("");
  const search = useDebounced(searchText.trim());
  const [refreshing, setRefreshing] = useState(false);

  // "Assigned to me" needs the member's ID, which every list response carries.
  const [membershipId, setMembershipId] = useState<string | null>(null);
  const filters = useMemo(
    () => leadFilters({ status: LEAD_SEGMENTS[segment]?.status ?? "", quick, search, membershipId }),
    [segment, quick, search, membershipId],
  );
  const list = useLeadList(company.id, filters);
  const firstPage = list.data?.pages[0];
  if (firstPage && firstPage.membershipId !== membershipId) setMembershipId(firstPage.membershipId);
  const waitingForMember = quick === "mine" && !membershipId;

  // Rows compare against the moment the data arrived, so month titles and follow-up notes agree.
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);
  const items = useMemo(() => {
    const seen = new Set<string>();
    const leads = (list.data?.pages.flatMap(page => page.leads) ?? []).filter(lead => !seen.has(lead.id) && Boolean(seen.add(lead.id)));
    return leadListItems(leads, now);
  }, [list.data, now]);

  const openLead = useCallback((leadId: string) => router.push({ pathname: "/lead/[leadId]", params: { leadId } }), []);
  const setQuick = (value: LeadQuickFilter) => router.setParams({ filter: value ?? "" });
  const pickFilter = () => show({
    title: "Show",
    actions: [{ label: "All Leads", onPress: () => setQuick(null) }, ...LEAD_QUICK_FILTERS.map(option => ({ label: option.label, onPress: () => setQuick(option.value) }))],
  });

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  const renderItem = useCallback(({ item }: { item: LeadListItem }) => (item.type === "header"
    ? <Text variant="sectionHeader" color="secondaryLabel" accessibilityRole="header" style={styles.month}>{item.title}</Text>
    : <View style={styles.cardGap}><LeadCard lead={item.lead} now={now} onPress={openLead} /></View>), [openLead, now]);

  const metrics = firstPage?.metrics;
  const filtered = Boolean(search || quick || segment > 0);
  const loading = list.isPending || waitingForMember;
  const quickLabel = quick ? LEAD_QUICK_FILTERS.find(option => option.value === quick)?.label : null;

  return (
    <GlassTarget tab="leads" style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Leads"
        subtitle={metrics ? `${countOf(metrics.total, "lead")} · ${metrics.new.toLocaleString("en-GB")} new` : " "}
        actions={(
          <>
            <HeroButton symbol="chart" label="Pipeline" onPress={() => router.push("/pipeline")} />
            <HeroButton symbol="filter" label={quickLabel ? `Filter, ${quickLabel}` : "Filter"} active={Boolean(quick)} onPress={pickFilter} />
            <HeroButton symbol="plus" label="New lead" onPress={() => router.push("/new-lead")} />
          </>
        )}
      >
        <HeroSearch value={searchText} onChangeText={setSearchText} placeholder="Search name, phone or email" accessibilityLabel="Search leads" />
      </HeroHeader>

      <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>
        <FlashList
          onScroll={onTabBarScroll}
          scrollEventThrottle={16}
          data={loading || (list.isError && !items.length) ? [] : items}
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
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillScroll} contentContainerStyle={styles.pills} accessibilityRole="tablist" accessibilityLabel="Stage">
                {LEAD_SEGMENTS.map((option, index) => (
                  <FilterPill key={option.label} label={option.label} count={metrics?.[option.metric]} selected={segment === index} onPress={() => setSegment(index)} />
                ))}
              </ScrollView>
              {quickLabel ? <Text variant="footnote" color="secondaryLabel" style={styles.note}>{`Showing: ${quickLabel}`}</Text> : null}
            </View>
          )}
          ListEmptyComponent={loading ? (
            <View style={styles.state} accessible accessibilityLabel="Loading leads"><ActivityIndicator color={colors.secondaryLabel} /></View>
          ) : list.isError ? (
            <View style={styles.errorGroup}>
              <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "The leads did not load."}>
                <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
              </GroupedSection>
            </View>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{filtered ? "No Results" : "No Leads"}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>
                {filtered ? "Try another name or number, or another filter." : "New enquiries from your website, ads and team appear here."}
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
  month: { marginTop: 18, marginBottom: 8, marginHorizontal: 4 },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  errorGroup: { paddingTop: 18 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
