import type { MobileNotification, NotificationType } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { NOTIFICATIONS_SHOWN, useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "@/api/notifications";
import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { NoInternet, OfflineNote, waitsForInternet } from "@/components/ui/offline";
import { PressScale } from "@/components/ui/press-scale";
import { ChipButton } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { ListSkeleton } from "@/components/ui/skeleton";
import { useActiveCompany } from "@/features/company/active-company";
import { compactTime } from "@/lib/dates";
import { useLargeText } from "@/lib/text-scale";
import { cardEdge, groundStyle, useColors, useScheme } from "@/theme";
import { radius, space } from "@/theme/tokens";

const KIND: Record<NotificationType, SymbolName> = {
  LEAD_ASSIGNED: "people",
  LEAD_UNASSIGNED: "people",
  AUTOMATION: "sparkles",
  APPROVAL_REQUESTED: "checkCircle",
  INBOX_MESSAGE: "bubble",
  INBOX_ASSIGNED: "bubble",
  AI_CALL: "phone",
  VIDEO_CALL: "video",
};

/** The web bell's notifications on the phone: unread first in look, newest first in order. Tapping one reads it and opens what it is about. */
export default function NotificationsScreen() {
  const colors = useColors();
  const large = useLargeText();
  const dark = useScheme() === "dark";
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const list = useNotifications(company.id);
  const markRead = useMarkNotificationRead(company.id);
  const markAll = useMarkAllNotificationsRead(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);
  const unread = list.data?.unread ?? 0;

  function open(item: MobileNotification) {
    if (!item.readAt) markRead.mutate(item.id);
    if (item.type === "APPROVAL_REQUESTED") router.navigate("/approvals");
    // Before the lead: the call is what waits, not the client's record.
    else if (item.type === "VIDEO_CALL") router.navigate("/video-calls");
    else if (item.lead) router.navigate({ pathname: "/lead/[leadId]", params: { leadId: item.lead.id } });
    else if (item.type === "INBOX_MESSAGE" || item.type === "INBOX_ASSIGNED") router.navigate("/inbox");
  }

  async function refresh() {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <HeroHeader
        title="Notifications"
        subtitle={list.data ? (unread ? `${unread} unread` : "All caught up") : " "}
        onBack={() => router.back()}
        actions={unread ? <HeroButton symbol="checkmark" label="Mark all as read" onPress={() => { if (!markAll.isPending) markAll.mutate(); }} /> : undefined}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        {waitsForInternet(list) ? (
          <NoInternet onRetry={() => { void list.refetch(); }} />
        ) : list.isPending ? (
          <View style={styles.loading}><ListSkeleton label="Loading notifications" /></View>
        ) : list.isError ? (
          <View style={styles.state}>
            <Text variant="subhead" color="secondaryLabel" style={styles.center}>{list.error instanceof ApiError ? list.error.message : "Notifications did not load."}</Text>
            <ChipButton label="Try Again" accessibilityLabel="Try again" disabled={list.isRefetching} onPress={() => { void list.refetch(); }} />
          </View>
        ) : (
          <FlatList
            data={list.data.notifications}
            keyExtractor={item => item.id}
            contentContainerStyle={[styles.list, { paddingBottom: 32 + insets.bottom }]}
            refreshControl={<RefreshControl refreshing={refreshing && list.fetchStatus !== "paused"} onRefresh={refresh} tintColor={colors.secondaryLabel} />}
            ListHeaderComponent={<OfflineNote query={list} />}
            ListEmptyComponent={(
              <View style={styles.state}>
                <Glyph name="bellOutline" size={32} color={colors.secondaryLabel} />
                <Text variant="title3" color="secondaryLabel">No Notifications</Text>
                <Text variant="subhead" color="secondaryLabel" style={styles.center}>Lead assignments, approvals and inbox updates appear here.</Text>
              </View>
            )}
            ListFooterComponent={list.data.notifications.length >= NOTIFICATIONS_SHOWN
              ? <Text variant="footnote" color="secondaryLabel" style={styles.center}>{`The latest ${NOTIFICATIONS_SHOWN} notifications are shown.`}</Text>
              : undefined}
            renderItem={({ item }) => {
              const fresh = !item.readAt;
              return (
                <PressScale
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={[fresh ? "Unread" : null, item.title, item.body, compactTime(item.createdAt, now)].filter(Boolean).join(", ")}
                  onPress={() => open(item)}
                  style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
                >
                  <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name={KIND[item.type]} size={18} color={colors.tint} /></View>
                  <View style={styles.body}>
                    <View style={large ? null : styles.line}>
                      <Text variant="headline" weight={fresh ? "700" : "600"} numberOfLines={large ? 4 : 2} style={large ? null : styles.title}>{item.title}</Text>
                      <Text variant="caption" color={fresh ? "tint" : "secondaryLabel"}>{compactTime(item.createdAt, now)}</Text>
                    </View>
                    {item.body ? <Text variant="footnote" color="secondaryLabel" numberOfLines={large ? 4 : 2}>{item.body}</Text> : null}
                  </View>
                  {fresh ? <View style={[styles.dot, { backgroundColor: colors.tint }]} /> : null}
                </PressScale>
              );
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  list: { paddingHorizontal: space.screen, paddingTop: 18, gap: 10 },
  state: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  loading: { paddingHorizontal: space.screen, paddingTop: 18 },
  // Unread shows as a bold title, a tinted time and a dot; an outline on every card was too loud.
  card: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14, borderRadius: radius.richCard, borderCurve: "continuous" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 2, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 8 },
});
