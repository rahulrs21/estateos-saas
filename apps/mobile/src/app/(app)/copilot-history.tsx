import { router } from "expo-router";
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useCopilotConversations, useDeleteCopilotConversation } from "@/api/copilot";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { ChipButton, SheetHero } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useActiveCompany } from "@/features/company/active-company";
import { ask } from "@/lib/ask";
import { compactTime } from "@/lib/dates";
import { cardEdge, groundStyle, useColors, useScheme } from "@/theme";
import { radius, size, space } from "@/theme/tokens";

/** The member's own Copilot conversations (private to them), most recent first. */
export default function CopilotHistoryScreen() {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const list = useCopilotConversations(company.id);
  const remove = useDeleteCopilotConversation(company.id);

  function confirmDelete(id: string, title: string) {
    ask("Delete this conversation?", `"${title}" and its answers are removed for good.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        main: true,
        onPress: () => remove.mutate(id),
        // In Liquid Glass it takes a slide, and the dialog waits for the server.
        slide: { label: "Slide to Delete", pending: "Deleting…", done: "Deleted", failed: "Not deleted. Slide to try again.", run: () => remove.mutateAsync(id) },
      },
    ]);
  }

  let body: React.ReactNode;
  if (list.isPending) {
    body = <View style={styles.state}><ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading conversations" /></View>;
  } else if (list.isError) {
    body = (
      <View style={styles.state}>
        <Text variant="subhead" color="secondaryLabel" style={styles.center}>{list.error instanceof ApiError ? list.error.message : "Conversations did not load."}</Text>
        <ChipButton label="Try Again" accessibilityLabel="Try again" disabled={list.isRefetching} onPress={() => { void list.refetch(); }} />
      </View>
    );
  } else {
    body = (
      <FlatList
        data={list.data.conversations}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: 32 + insets.bottom }]}
        ListEmptyComponent={(
          <View style={styles.state}>
            <Glyph name="sparkles" size={30} color={colors.secondaryLabel} />
            <Text variant="title3" color="secondaryLabel">No Conversations Yet</Text>
            <Text variant="subhead" color="secondaryLabel" style={styles.center}>Your questions to the Copilot are kept here, visible only to you.</Text>
          </View>
        )}
        ListFooterComponent={list.data.hasNext ? <Text variant="footnote" color="secondaryLabel" style={[styles.center, styles.more]}>Older conversations are on the web.</Text> : undefined}
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}>
            <PressScale
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${compactTime(item.lastMessageAt)}`}
              accessibilityHint="Opens the conversation"
              onPress={() => router.navigate({ pathname: "/ask-ai", params: { conversationId: item.id, at: String(Date.now()) } })}
              style={styles.body}
            >
              <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name="sparkles" size={16} color={colors.tint} /></View>
              <View style={styles.text}>
                <Text variant="headline" numberOfLines={2}>{item.title}</Text>
                <Text variant="caption" color="secondaryLabel">{`${compactTime(item.lastMessageAt)} · ${item.messageCount} messages`}</Text>
              </View>
            </PressScale>
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`} hitSlop={8} onPress={() => confirmDelete(item.id, item.title)} style={styles.delete}>
              <Glyph name="trash" size={18} color={colors.secondaryLabel} />
            </Pressable>
          </View>
        )}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.groupedBackground }]}>
      <SheetHero title="Conversations" subtitle="Your Copilot history, private to you" onClose={() => router.back()} topInset={Platform.OS === "android" ? insets.top : 0} />
      <View style={[styles.sheet, groundStyle(colors)]}>{body}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  list: { paddingHorizontal: space.screen, paddingTop: 18, gap: 10 },
  state: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  center: { textAlign: "center" },
  more: { padding: 16 },
  card: { flexDirection: "row", alignItems: "center", borderRadius: radius.richCard, borderCurve: "continuous", paddingStart: 14 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  body: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 3 },
  delete: { width: size.touch, height: size.touch, alignItems: "center", justifyContent: "center" },
});
