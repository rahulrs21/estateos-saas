import { companyRoleLabels } from "@estateos/shared/mobile";
import { spacing } from "@estateos/shared/tokens";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useInboxCounts, useTaskCount } from "@/api/queries";
import { Button } from "@/design/button";
import { OfflineBanner } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { StatTile } from "@/features/home/stat-tile";
import { dubaiDayLabel, firstName, greeting } from "@/lib/greeting";

export default function HomeScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { company, me } = useActiveCompany();
  const inbox = useInboxCounts(company.id);
  const tasks = useTaskCount(company.id);
  const [refreshing, setRefreshing] = useState(false);

  const name = firstName(me.user.displayName);
  const failure = [inbox.error, tasks.error].find(error => error && !(error instanceof ApiError && error.code === "NETWORK_ERROR"));
  const valueOf = <T,>(query: { data: T | undefined; isError: boolean }, pick: (data: T) => number) =>
    query.data !== undefined ? pick(query.data) : query.isError ? null : undefined;

  async function refresh() {
    setRefreshing(true);
    await Promise.all([inbox.refetch(), tasks.refetch()]);
    setRefreshing(false);
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing[4] }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
    >
      <View style={styles.header}>
        <Text variant="footnote" tone="muted">{dubaiDayLabel()}</Text>
        <Text variant="title1" accessibilityRole="header">{name ? `${greeting()}, ${name}` : greeting()}</Text>
        <Text tone="muted">{company.name} · {companyRoleLabels[company.role]}</Text>
      </View>

      <OfflineBanner />

      <View style={styles.section}>
        <Text variant="headline" accessibilityRole="header">Today</Text>
        <View style={styles.grid}>
          <StatTile label="Unread conversations" icon="chat" tone="blue" value={valueOf(inbox, counts => counts.UNREAD)} />
          <StatTile label="Conversations assigned to you" icon="personBadge" tone="violet" value={valueOf(inbox, counts => counts.MINE)} />
          <StatTile label="Open tasks and follow-ups" icon="tasks" tone="amber" value={valueOf(tasks, count => count)} />
        </View>
        {failure ? (
          <View style={styles.failure}>
            <Text variant="footnote" tone="destructive">{failure instanceof ApiError ? failure.message : "Some numbers did not load."}</Text>
            <Button title="Try again" variant="secondary" block={false} onPress={refresh} />
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing[4], paddingBottom: spacing[10], gap: spacing[5] },
  header: { gap: spacing[1], paddingHorizontal: spacing[1] },
  section: { gap: spacing[3] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3] },
  failure: { gap: spacing[2], alignItems: "flex-start" },
});
