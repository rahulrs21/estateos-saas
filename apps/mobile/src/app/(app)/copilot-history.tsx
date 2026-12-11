import { minTouchTarget, spacing } from "@estateos/shared/tokens";
import { router } from "expo-router";
import { Alert, FlatList, Pressable, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { useCopilotConversations, useDeleteCopilotConversation } from "@/api/copilot";
import { Icon } from "@/design/icon";
import { EmptyState, ErrorState, FullScreenLoader } from "@/design/states";
import { Text } from "@/design/text";
import { elevation, shape, useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { compactTime } from "@/lib/dates";

/** The member's own Copilot conversations (private to them), most recent first. */
export default function CopilotHistoryScreen() {
  const theme = useTheme();
  const { colors, materials } = theme;
  const { company } = useActiveCompany();
  const list = useCopilotConversations(company.id);
  const remove = useDeleteCopilotConversation(company.id);

  if (list.isPending) return <FullScreenLoader label="Loading conversations" />;
  if (list.isError) return <ErrorState message={list.error instanceof ApiError ? list.error.message : "Conversations did not load."} onRetry={() => list.refetch()} retrying={list.isRefetching} />;

  function confirmDelete(id: string, title: string) {
    Alert.alert("Delete this conversation?", `"${title}" and its answers are removed for good.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => remove.mutate(id) },
    ]);
  }

  return (
    <FlatList
      style={{ backgroundColor: materials.canvas }}
      data={list.data.conversations}
      keyExtractor={item => item.id}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<EmptyState icon="history" title="No conversations yet" message="Your questions to the Copilot are kept here, visible only to you." />}
      ListFooterComponent={list.data.hasNext ? <Text variant="footnote" tone="muted" align="center" style={styles.more}>Older conversations are on the web.</Text> : undefined}
      renderItem={({ item }) => (
        <View style={styles.cell}>
          <View style={[styles.card, elevation(theme, 1), { backgroundColor: colors.card, borderColor: materials.glassBorder }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${compactTime(item.lastMessageAt)}`}
              accessibilityHint="Opens the conversation"
              onPress={() => router.navigate({ pathname: "/copilot", params: { conversationId: item.id, at: String(Date.now()) } })}
              style={({ pressed }) => [styles.body, pressed ? styles.pressed : null]}
            >
              <Text weight="700" numberOfLines={2}>{item.title}</Text>
              <Text variant="caption" tone="muted">{`${compactTime(item.lastMessageAt)} · ${item.messageCount} messages`}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`} hitSlop={8} onPress={() => confirmDelete(item.id, item.title)} style={styles.delete}>
              <Icon name="trash" size={18} color={colors.mutedForeground} />
            </Pressable>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: spacing[3], paddingBottom: spacing[12] },
  cell: { paddingHorizontal: spacing[4], paddingVertical: 5 },
  card: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingStart: spacing[4], borderRadius: shape.card, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, gap: 3, paddingVertical: spacing[3] + 2 },
  delete: { width: minTouchTarget, height: minTouchTarget, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
  more: { padding: spacing[4] },
});
