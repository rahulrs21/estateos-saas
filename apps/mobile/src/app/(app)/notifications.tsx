import type { MobileNotification, NotificationType } from "@estateos/shared/mobile";
import { minTouchTarget, spacing } from "@estateos/shared/tokens";
import { router, Stack } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "@/api/notifications";
import { Icon, type IconName } from "@/design/icon";
import { Skeleton } from "@/design/skeleton";
import { EmptyState, ErrorState } from "@/design/states";
import { Text } from "@/design/text";
import { elevation, shape, useTheme, type Theme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { compactTime } from "@/lib/dates";

const KIND: Record<NotificationType, { icon: IconName; tone: keyof Theme["tiles"] }> = {
  LEAD_ASSIGNED: { icon: "leads", tone: "teal" },
  LEAD_UNASSIGNED: { icon: "leads", tone: "amber" },
  AUTOMATION: { icon: "tasks", tone: "violet" },
  APPROVAL_REQUESTED: { icon: "checkCircle", tone: "rose" },
  INBOX_MESSAGE: { icon: "inbox", tone: "blue" },
  INBOX_ASSIGNED: { icon: "inbox", tone: "blue" },
  AI_CALL: { icon: "phone", tone: "violet" },
};

/** The web bell's notifications on the phone: unread first in look, newest first in order. Tapping one reads it and opens its lead. */
export default function NotificationsScreen() {
  const theme = useTheme();
  const { colors, materials, tiles } = theme;
  const { company } = useActiveCompany();
  const list = useNotifications(company.id);
  const markRead = useMarkNotificationRead(company.id);
  const markAll = useMarkAllNotificationsRead(company.id);
  const [refreshing, setRefreshing] = useState(false);
  const now = useMemo(() => new Date(list.dataUpdatedAt), [list.dataUpdatedAt]);
  const unread = list.data?.unread ?? 0;

  function open(item: MobileNotification) {
    if (!item.readAt) markRead.mutate(item.id);
    if (item.lead) router.navigate({ pathname: "/lead/[leadId]", params: { leadId: item.lead.id } });
    else if (item.type === "INBOX_MESSAGE" || item.type === "INBOX_ASSIGNED") router.navigate("/inbox");
  }

  async function refresh() {
    setRefreshing(true);
    await list.refetch();
    setRefreshing(false);
  }

  return (
    <View style={[styles.screen, { backgroundColor: materials.canvas }]}>
      <Stack.Screen
        options={{
          headerRight: unread ? () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Mark all as read" hitSlop={12} onPress={() => markAll.mutate()} disabled={markAll.isPending}>
              <Text tone="primary" weight="700">Read all</Text>
            </Pressable>
          ) : undefined,
        }}
      />
      {list.isPending ? (
        <View style={styles.loading}>{Array.from({ length: 6 }, (_, index) => <View key={index} style={styles.skeletonRow}><Skeleton width="60%" /><Skeleton width="85%" height={12} /></View>)}</View>
      ) : list.isError ? (
        <ErrorState message={list.error instanceof ApiError ? list.error.message : "Notifications did not load."} onRetry={() => list.refetch()} retrying={list.isRefetching} />
      ) : (
        <FlatList
          data={list.data.notifications}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
          ListEmptyComponent={<EmptyState icon="checkCircle" title="No notifications" message="Lead assignments, approvals and inbox updates appear here." />}
          renderItem={({ item }) => {
            const kind = KIND[item.type];
            const fresh = !item.readAt;
            return (
              <View style={styles.cell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[fresh ? "Unread" : null, item.title, item.body, compactTime(item.createdAt, now)].filter(Boolean).join(", ")}
                  onPress={() => open(item)}
                  style={({ pressed }) => [styles.card, elevation(theme, 1), { backgroundColor: pressed ? colors.muted : colors.card, borderColor: fresh ? colors.primary : materials.glassBorder }, fresh ? styles.fresh : null]}
                >
                  <View style={[styles.icon, { backgroundColor: tiles[kind.tone].bg }]}><Icon name={kind.icon} size={18} color={tiles[kind.tone].fg} /></View>
                  <View style={styles.body}>
                    <View style={styles.line}>
                      <Text weight={fresh ? "800" : "600"} numberOfLines={2} style={styles.title}>{item.title}</Text>
                      <Text variant="caption" tone={fresh ? "primary" : "muted"}>{compactTime(item.createdAt, now)}</Text>
                    </View>
                    {item.body ? <Text variant="footnote" tone="muted" numberOfLines={2}>{item.body}</Text> : null}
                  </View>
                  {fresh ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
                </Pressable>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { paddingTop: spacing[2] },
  skeletonRow: { gap: spacing[2], paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  list: { paddingVertical: spacing[3], paddingBottom: spacing[12] },
  cell: { paddingHorizontal: spacing[4], paddingVertical: 5 },
  card: { flexDirection: "row", alignItems: "flex-start", gap: spacing[3], padding: spacing[3] + 2, minHeight: minTouchTarget + 16, borderRadius: shape.card, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth },
  fresh: { borderWidth: 1 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 2, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: spacing[2] },
  title: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
});
