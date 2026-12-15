import type { NativeStackHeaderItem } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Platform, RefreshControl, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useLeadList } from "@/api/leads";
import { HeaderButton } from "@/components/ui/buttons";
import { GroupedSection } from "@/components/ui/grouped-section";
import { LargeTitleHeader } from "@/components/ui/large-title-screen";
import { ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { LeadListRow } from "@/features/leads/lead-list-row";
import {
  LEAD_QUICK_FILTERS, LEAD_SEGMENTS, leadFilters, leadListItems, quickFilterFrom, segmentLabels, type LeadListItem, type LeadQuickFilter,
} from "@/features/leads/leads-model";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

const IOS = Platform.OS === "ios";

/** 02 Leads (DESIGN_SPEC.md, section 4): search, stage segments, leads grouped by the month they came in. */
export default function LeadsScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const quick = quickFilterFrom(useLocalSearchParams<{ filter?: string }>().filter);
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

  // Rows compare against the moment the data arrived, so month titles agree.
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);
  const items = useMemo(() => {
    const seen = new Set<string>();
    // A lead created while scrolling can shift later pages by one; never show it twice.
    const leads = (list.data?.pages.flatMap(page => page.leads) ?? []).filter(lead => !seen.has(lead.id) && Boolean(seen.add(lead.id)));
    return leadListItems(leads, now);
  }, [list.data, now]);

  const openLead = useCallback((leadId: string) => router.push({ pathname: "/lead/[leadId]", params: { leadId } }), []);
  const setQuick = useCallback((value: LeadQuickFilter) => router.setParams({ filter: value ?? "" }), []);

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  const renderItem = useCallback(({ item }: { item: LeadListItem }) => (item.type === "header"
    ? <Text variant="sectionHeader" color="secondaryLabel" accessibilityRole="header" style={styles.month}>{item.title}</Text>
    : <LeadListRow lead={item.lead} first={item.first} last={item.last} onPress={openLead} />), [openLead]);

  const filtered = Boolean(search || quick || segment > 0);
  const loading = list.isPending || waitingForMember;

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <Stack.Screen
        options={IOS ? {
          headerSearchBarOptions: {
            placeholder: "Search",
            hideWhenScrolling: false,
            onChangeText: event => setSearchText(event.nativeEvent.text),
            onCancelButtonPress: () => setSearchText(""),
          },
          unstable_headerRightItems: () => headerItems(quick, setQuick),
        } : {
          headerRight: () => (
            <View style={styles.headerButtons}>
              <HeaderButton symbol="filter" accessibilityLabel={quick ? "Filter, on" : "Filter"} onPress={() => router.push({ pathname: "/lead-filter", params: { current: quick ?? "" } })} />
              <HeaderButton symbol="plus" accessibilityLabel="New lead" onPress={() => router.push("/new-lead")} />
            </View>
          ),
        }}
      />
      <FlashList
        data={loading || (list.isError && !items.length) ? [] : items}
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
            {IOS ? null : <LargeTitleHeader title="Leads" />}
            {IOS ? null : <SearchField value={searchText} onChangeText={setSearchText} accessibilityLabel="Search leads" />}
            <SegmentedControl values={segmentLabels(firstPage?.metrics)} selectedIndex={segment} onChange={setSegment} accessibilityLabel="Stage" />
            {quick ? (
              <Text variant="footnote" color="secondaryLabel" style={styles.filterNote}>
                {LEAD_QUICK_FILTERS.find(option => option.value === quick)?.label}
              </Text>
            ) : null}
          </View>
        )}
        ListEmptyComponent={loading ? (
          <View style={styles.state} accessible accessibilityLabel="Loading leads"><ActivityIndicator color={colors.secondaryLabel} /></View>
        ) : list.isError ? (
          <View style={styles.stateGroup}>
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
        ListFooterComponent={list.isFetchingNextPage ? (
          <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
        ) : list.isFetchNextPageError ? (
          <View style={styles.stateGroup}>
            <GroupedSection footer="More leads did not load.">
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.fetchNextPage(); }} />
            </GroupedSection>
          </View>
        ) : null}
      />
    </View>
  );
}

/** iPhone: "+" (rightmost), then the filter menu; the menu ticks the active choice and its symbol fills. */
function headerItems(quick: LeadQuickFilter, setQuick: (value: LeadQuickFilter) => void): NativeStackHeaderItem[] {
  return [
    { type: "button", label: "New lead", icon: { type: "sfSymbol", name: "plus" }, onPress: () => router.push("/new-lead") },
    {
      type: "menu",
      label: quick ? "Filter, on" : "Filter",
      icon: { type: "sfSymbol", name: quick ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle" },
      menu: {
        items: [
          { type: "action", label: "All Leads", state: quick ? "off" : "on", onPress: () => setQuick(null) },
          ...LEAD_QUICK_FILTERS.map(option => ({
            type: "action" as const,
            label: option.label,
            state: quick === option.value ? ("on" as const) : ("off" as const),
            onPress: () => setQuick(option.value),
          })),
        ],
      },
    },
  ];
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.screen, paddingBottom: 32 },
  header: { gap: 10, paddingTop: IOS ? 8 : 0 },
  filterNote: { marginHorizontal: space.rowHorizontal },
  month: { marginTop: 18, marginBottom: space.headerGap, marginHorizontal: space.rowHorizontal },
  headerButtons: { flexDirection: "row" },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  stateGroup: { paddingTop: 18 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
