import type { MobileVideoCall } from "@estateos/shared/mobile";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useVideoCalls } from "@/api/video-calls";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { VideoCallRow } from "@/features/video/video-call-row";
import { uniqueById } from "@/lib/unique";
import { groundStyle, useColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

type Item = { key: string; heading: string } | { key: string; call: MobileVideoCall };

/** The member's video calls: live now, coming up, and past ones. The host and those invited see a call; owners and administrators every client call. */
export default function VideoCallsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const list = useVideoCalls(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);
  const first = list.data?.pages[0];

  const items = useMemo<Item[]>(() => {
    const group = (heading: string, calls: MobileVideoCall[]): Item[] => (calls.length ? [{ key: heading, heading }, ...calls.map(call => ({ key: call.id, call }))] : []);
    const past = uniqueById(list.data?.pages.flatMap(page => page.past) ?? []);
    return [...group("Live Now", first?.live ?? []), ...group("Upcoming", first?.upcoming ?? []), ...group("Past", past)];
  }, [first, list.data]);
  const renderItem = useCallback(({ item }: { item: Item }) => ("heading" in item
    ? <Text variant="headline" accessibilityRole="header" style={styles.heading}>{item.heading}</Text>
    : <View style={styles.gap}><VideoCallRow call={item.call} now={now} /></View>), [now]);
  const refresh = async () => {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Video Calls"
        subtitle="With colleagues and clients"
        onBack={() => router.back()}
        actions={first?.configured ? <HeroButton symbol="plus" label="New video call" onPress={() => router.push("/video-call-form")} /> : undefined}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        <FlashList
          data={items}
          keyExtractor={item => item.key}
          getItemType={item => ("heading" in item ? "heading" : "call")}
          renderItem={renderItem}
          contentContainerStyle={{ ...styles.content, paddingBottom: 32 + insets.bottom }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage && !list.isError) void list.fetchNextPage();
          }}
          refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
          ListHeaderComponent={(
            <>
              <OfflineNote query={list} />
              {first && !first.configured ? (
                <View style={styles.state} accessibilityRole="alert">
                  <Text variant="headline">Video Calls Are Not Set Up Yet</Text>
                  <Text variant="subhead" color="secondaryLabel" style={styles.center}>Your EstateOS server needs a video service before calls can start.</Text>
                </View>
              ) : null}
            </>
          )}
          ListEmptyComponent={waitsForInternet(list) ? (
            <NoInternet onRetry={() => { void list.refetch(); }} />
          ) : list.isPending ? (
            <ListSkeleton label="Loading video calls" />
          ) : list.isError ? (
            <GroupedSection footer={list.error instanceof ApiError ? list.error.message : "Your video calls did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void list.refetch(); }} />
            </GroupedSection>
          ) : first?.configured ? (
            <View style={styles.state}>
              <Text variant="title3" color="secondaryLabel">No Video Calls Yet</Text>
              <Text variant="subhead" color="secondaryLabel" style={styles.center}>Tap + to call a colleague now or plan a call with a client. Clients join from a link, with no app or account.</Text>
            </View>
          ) : null}
          ListFooterComponent={list.isFetchingNextPage ? (
            <View style={styles.footer}><ActivityIndicator color={colors.secondaryLabel} /></View>
          ) : list.isError && items.length ? (
            <GroupedSection footer="The video calls did not load.">
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void (list.hasNextPage ? list.fetchNextPage() : list.refetch()); }} />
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
  content: { paddingHorizontal: space.screen, paddingTop: 16 },
  heading: { paddingTop: 8, paddingBottom: 10 },
  gap: { marginBottom: 10 },
  state: { alignItems: "center", gap: 6, paddingVertical: 40, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  footer: { paddingVertical: 20 },
});
