import { MEETING_RANGES, type CallSubject, type MeetingRange, type MobileMeeting } from "@estateos/shared/mobile";
import { FlashList } from "@shopify/flash-list";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useMeetings } from "@/api/meetings";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { MeetingRow } from "@/features/meetings/meeting-row";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

const RANGE_LABELS: Record<MeetingRange, string> = { UPCOMING: "Upcoming", PAST: "Past", ALL: "All" };
const EMPTY: Record<MeetingRange, string> = { UPCOMING: "No Upcoming Meetings", PAST: "No Past Meetings", ALL: "No Meetings" };

/** The meetings the member may see (their own, those on their leads, or the company's), or those with one customer. */
export default function MeetingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const { kind, id, name } = useLocalSearchParams<{ kind?: string; id?: string; name?: string }>();
  const subject = useMemo<CallSubject | null>(() => (id ? { kind: kind === "CONTACT" ? "CONTACT" : "LEAD", id } : null), [id, kind]);
  const [range, setRange] = useState<MeetingRange>(subject ? "ALL" : "UPCOMING");
  const list = useMeetings(company.id, range, subject);
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => new Date());

  const meetings = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages.flatMap(page => page.meetings) ?? []).filter(meeting => !seen.has(meeting.id) && Boolean(seen.add(meeting.id)));
  }, [list.data]);
  const renderItem = useCallback(({ item }: { item: MobileMeeting }) => <View style={styles.cardGap}><MeetingRow meeting={item} now={now} /></View>, [now]);
  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader title="Meetings" subtitle={subject && name ? `With ${name}` : "Times are in Dubai"} onBack={() => router.back()} />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <View style={styles.ranges} accessibilityRole="tablist">
          {MEETING_RANGES.map(value => <FilterPill key={value} label={RANGE_LABELS[value]} selected={range === value} onPress={() => setRange(value)} />)}
        </View>
        <FlashList
          data={meetings}
          keyExtractor={item => item.id}
          renderItem={renderItem}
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
            <ListSkeleton label="Loading meetings" />
          ) : list.isError ? (
            <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "Your meetings did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
            </GroupedSection>
          ) : (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">{EMPTY[range]}</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>Open a lead or contact and tap Schedule Meeting to plan a video call, phone call or visit.</Text>
            </View>
          )}
          ListFooterComponent={list.isFetchingNextPage ? (
            <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
          ) : list.isError && meetings.length ? (
            <GroupedSection footer="More meetings did not load.">
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.fetchNextPage(); }} />
            </GroupedSection>
          ) : null}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  ranges: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: space.screen, paddingTop: 16, paddingBottom: 10 },
  content: { paddingHorizontal: space.screen, paddingTop: 4 },
  cardGap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
