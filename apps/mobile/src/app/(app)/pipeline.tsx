import type { LeadStatus } from "@estateos/shared/leads";
import { pipelineColumnValue, type MobileLeadSummary } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { memo, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { NO_LEAD_FILTERS, useLeadList } from "@/api/leads";
import { useActionSheet } from "@/components/ui/action-sheet";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { askAbout } from "@/features/copilot/ask-subject";
import { LeadCard } from "@/features/leads/lead-card";
import { openLeadFromCard } from "@/features/leads/lead-transition";
import { countOf } from "@/lib/count";
import { groundStyle, useColors, useScheme } from "@/theme";
import { radius, space, stageColors } from "@/theme/tokens";

const GAP = 12;

/**
 * The pipeline, as the web's leads kanban: one column per stage of the company's default pipeline,
 * in its order and its own stage names. Columns snap sideways; each loads its own leads (filtered by
 * status, as the web filters stages), so its count is exact and long columns page in. The header
 * shows the count and the column's value (the web's rule: the sum of each lead's top budget when
 * they share one currency; "+" while more leads are still to load). Tapping a lead opens it, where
 * its stage is changed. Deal records are not on the web yet, so they are not here either.
 */
export default function PipelineScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { company } = useActiveCompany();
  const all = useLeadList(company.id, NO_LEAD_FILTERS);
  const first = all.data?.pages[0];
  const stages = first?.stages ?? [];
  const { show, sheet } = useActionSheet();
  const columnWidth = Math.min(380, width - space.screen * 2 - 28);
  const [now] = useState(() => new Date());

  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Pipeline"
        subtitle={first ? `${countOf(first.total, "lead")} · ${countOf(stages.length, "stage")}` : " "}
        onBack={() => router.back()}
        actions={(
          <HeroButton
            symbol="sparkles"
            label="AI for your pipeline"
            onPress={() => show({
              title: "Pipeline",
              actions: [
                { label: "Summarize with AI", onPress: () => router.push("/pipeline-summary") },
                { label: "Ask a Question", onPress: () => askAbout("pipeline") },
              ],
            })}
          />
        )}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        {waitsForInternet(all) ? (
          <NoInternet onRetry={() => { void all.refetch(); }} />
        ) : all.isPending ? (
          <View style={styles.state} accessible accessibilityLabel="Loading the pipeline"><ActivityIndicator color={colors.secondaryLabel} /></View>
        ) : all.isError && !first ? (
          <View style={styles.state}>
            <ListRow title="Try Again" subtitle={all.error instanceof ApiError ? all.error.message : "The pipeline did not load."} subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void all.refetch(); }} />
          </View>
        ) : (
          <FlatList
            horizontal
            data={stages}
            keyExtractor={stage => stage.status}
            showsHorizontalScrollIndicator={false}
            snapToInterval={columnWidth + GAP}
            snapToAlignment="start"
            decelerationRate="fast"
            contentContainerStyle={[styles.columns, { paddingBottom: insets.bottom + 12 }]}
            accessibilityLabel="Pipeline stages"
            renderItem={({ item }) => <StageColumn companyId={company.id} status={item.status} name={item.name} width={columnWidth} now={now} />}
          />
        )}
      </View>
      {sheet}
    </View>
  );
}

const StageColumn = memo(function StageColumn({ companyId, status, name, width, now }: { companyId: string; status: LeadStatus; name: string; width: number; now: Date }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const filters = useMemo(() => ({ ...NO_LEAD_FILTERS, status }), [status]);
  const column = useLeadList(companyId, filters);
  const [refreshing, setRefreshing] = useState(false);
  const leads = useMemo(() => {
    const seen = new Set<string>();
    return (column.data?.pages.flatMap(page => page.leads) ?? []).filter(lead => !seen.has(lead.id) && Boolean(seen.add(lead.id)));
  }, [column.data]);
  const total = column.data?.pages[0]?.total;
  const value = pipelineColumnValue(leads);
  const refresh = async () => {
    setRefreshing(true);
    try { await column.refetch(); } finally { setRefreshing(false); }
  };
  const tone = stageColors[status];

  return (
    <View style={[styles.column, { width, backgroundColor: dark ? "rgba(255,255,255,0.04)" : "rgba(8,117,99,0.05)" }]}>
      <View
        style={styles.columnHead}
        accessible
        accessibilityRole="header"
        accessibilityLabel={[name, total != null ? countOf(total, "lead") : null, value ? `worth ${value}${column.hasNextPage ? " or more" : ""}` : null].filter(Boolean).join(", ")}
      >
        <View style={[styles.dot, { backgroundColor: tone }]} />
        <Text variant="headline" numberOfLines={1} style={styles.flex}>{name}</Text>
        {total != null ? <View style={[styles.count, { backgroundColor: `${tone}${dark ? "33" : "1F"}` }]}><Text variant="footnote" weight="700">{String(total)}</Text></View> : null}
      </View>
      <Text variant="subhead" weight="600" color={value ? "label" : "secondaryLabel"} style={styles.value}>
        {value ? `${value}${column.hasNextPage ? "+" : ""}` : "No budgets yet"}
      </Text>
      <FlatList
        data={leads}
        keyExtractor={lead => lead.id}
        renderItem={({ item }: { item: MobileLeadSummary }) => <View style={styles.cardGap}><LeadCard lead={item} now={now} onPress={openLeadFromCard} /></View>}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        onEndReachedThreshold={0.5}
        onEndReached={() => { if (column.hasNextPage && !column.isFetchingNextPage && !column.isError) void column.fetchNextPage(); }}
        refreshControl={<RefreshControl refreshing={refreshing && column.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
        ListHeaderComponent={<OfflineNote query={column} />}
        ListEmptyComponent={waitsForInternet(column) ? (
          <Text variant="subhead" color="secondaryLabel" style={styles.empty}>No internet. These leads load once it is back.</Text>
        ) : column.isPending ? (
          <ActivityIndicator color={colors.secondaryLabel} style={styles.empty} accessibilityLabel={`Loading ${name}`} />
        ) : column.isError ? (
          <ListRow title="Try Again" subtitle={column.error instanceof ApiError ? column.error.message : "These leads did not load."} subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void column.refetch(); }} />
        ) : (
          <Text variant="subhead" color="secondaryLabel" style={styles.empty}>No leads at this stage</Text>
        )}
        ListFooterComponent={column.isFetchingNextPage ? <ActivityIndicator color={colors.secondaryLabel} style={styles.footer} /> : undefined}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  columns: { gap: GAP, paddingHorizontal: space.screen, paddingTop: 18 },
  column: { flex: 1, borderRadius: radius.richCard, borderCurve: "continuous", paddingHorizontal: 10, paddingTop: 14 },
  columnHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  count: { minWidth: 28, minHeight: 24, paddingVertical: 2, borderRadius: 12, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  value: { paddingHorizontal: 4, marginTop: 4, marginBottom: 12 },
  cardGap: { marginBottom: 10 },
  empty: { textAlign: "center", paddingVertical: 32 },
  footer: { paddingVertical: 16 },
  state: { flex: 1, justifyContent: "center", paddingHorizontal: space.screen },
});
