import {
  CALL_DIRECTION_LABELS, CALL_DIRECTIONS, CALL_OUTCOME_LABELS, CALL_OUTCOMES, CALL_STATUS_LABELS, MANUAL_CALL_STATUSES,
} from "@estateos/shared/calls";
import { CALL_PERIODS, NO_CALL_FILTERS, type CallFilters, type CallSubject } from "@estateos/shared/mobile";
import { FlashList } from "@shopify/flash-list";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCalls } from "@/api/calls";
import { ApiError } from "@/api/client";
import { useActionSheet } from "@/components/ui/action-sheet";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { MenuPill } from "@/components/ui/pill";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { callItems, PERIOD_LABELS, SOURCE_LABELS, type CallListItem } from "@/features/calls/call-model";
import { CallRowCard } from "@/features/calls/call-row";
import { useActiveCompany } from "@/features/company/active-company";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const SOURCES = ["MANUAL", "PROVIDER", "AI_AGENT"] as const;

/**
 * Every call the member may see, newest first and grouped by Dubai day, as on the web: owners and
 * administrators see the company's, others their own and those on their leads. From a customer's
 * Calls card it lists only the calls with them.
 */
export default function CallsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const { kind, id, name } = useLocalSearchParams<{ kind?: string; id?: string; name?: string }>();
  const subject = useMemo<CallSubject | null>(() => (id ? { kind: kind === "CONTACT" ? "CONTACT" : "LEAD", id } : null), [id, kind]);
  const [filters, setFilters] = useState<CallFilters>(NO_CALL_FILTERS);
  const list = useCalls(company.id, subject ?? filters);
  const { show, sheet } = useActionSheet();
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => new Date());

  const first = list.data?.pages[0];
  // The list answers who may filter by agent; it stays offered while another filter loads.
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  if (first?.companyWide && first.agents !== agents && first.agents.length) setAgents(first.agents);

  const items = useMemo(() => callItems(list.data?.pages.flatMap(page => page.calls) ?? [], now), [list.data, now]);
  const filtering = !subject && Object.values(filters).some(value => value !== null);
  const change = (next: Partial<CallFilters>) => setFilters(current => ({ ...current, ...next }));

  function menu<K extends keyof CallFilters>(key: K, title: string, any: string, options: readonly { value: NonNullable<CallFilters[K]>; label: string }[]) {
    const chosen = options.find(option => option.value === filters[key]);
    return (
      <MenuPill
        name={title}
        value={chosen?.label ?? null}
        onPress={() => show({
          title,
          actions: [
            { label: any, selected: !chosen, onPress: () => change({ [key]: null }) },
            ...options.map(option => ({ label: option.label, selected: option === chosen, onPress: () => change({ [key]: option.value }) })),
          ],
        })}
      />
    );
  }

  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };
  const renderItem = useCallback(({ item }: { item: CallListItem }) => (item.type === "day"
    ? <Text variant="footnote" weight="600" color="secondaryLabel" accessibilityRole="header" style={styles.day}>{item.label}</Text>
    : <View style={styles.cardGap}><CallRowCard call={item.call} oneCustomer={Boolean(subject)} /></View>), [subject]);

  const total = first ? `${first.total.toLocaleString("en-GB")} ${first.total === 1 ? "call" : "calls"}` : " ";
  const whose = subject ? (name ? ` with ${name}` : "") : first && !first.companyWide ? ", yours and on your leads" : "";

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Calls" subtitle={first ? `${total}${whose}` : total} onBack={() => router.back()} />
      <View style={[styles.sheet, groundStyle(colors)]}>
        {subject ? null : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filterRow} accessibilityLabel="Filters">
            {filtering ? <MenuPill plain name="Clear" onPress={() => setFilters(NO_CALL_FILTERS)} /> : null}
            {menu("period", "Date", "Any date", CALL_PERIODS.map(value => ({ value, label: PERIOD_LABELS[value] })))}
            {menu("direction", "Direction", "Any direction", CALL_DIRECTIONS.map(value => ({ value, label: CALL_DIRECTION_LABELS[value] })))}
            {menu("status", "Status", "Any status", MANUAL_CALL_STATUSES.map(value => ({ value, label: CALL_STATUS_LABELS[value] })))}
            {menu("outcome", "Outcome", "Any outcome", CALL_OUTCOMES.map(value => ({ value, label: CALL_OUTCOME_LABELS[value] })))}
            {agents.length ? menu("agent", "Agent", "Everyone", agents.map(agent => ({ value: agent.id, label: agent.name }))) : null}
            {menu("source", "Recorded by", "Anyone", SOURCES.map(value => ({ value, label: SOURCE_LABELS[value] })))}
          </ScrollView>
        )}
        <FlashList
          data={items}
          keyExtractor={item => item.key}
          getItemType={item => item.type}
          renderItem={renderItem}
          contentContainerStyle={{ ...styles.content, ...(subject ? styles.contentTop : null), paddingBottom: 32 + insets.bottom }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={<OfflineNote query={list} />}
          ListEmptyComponent={waitsForInternet(list) ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label="Loading calls" />
          ) : list.isError ? (
            <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "Your calls did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
            </GroupedSection>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{filtering ? "No Results" : "No Calls"}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>
                {filtering ? "Change or clear the filters." : "Calls appear here when they are logged from a lead or contact."}
              </Text>
            </View>
          )}
          ListFooterComponent={list.isFetchingNextPage ? (
            <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
          ) : list.isError && items.length ? (
            <GroupedSection footer="Older calls did not load.">
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.fetchNextPage(); }} />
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
  filters: { flexGrow: 0, flexShrink: 0 },
  filterRow: { gap: 8, paddingHorizontal: space.screen, paddingTop: 16, paddingBottom: 10 },
  content: { paddingHorizontal: space.screen, paddingTop: 2 },
  contentTop: { paddingTop: 18 },
  day: { paddingTop: 8, paddingBottom: 8, paddingHorizontal: 4 },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
