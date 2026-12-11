import { COPILOT_STARTERS } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing, typography } from "@estateos/shared/tokens";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useCopilotChat, useCopilotConversation, useCopilotStatus, type CopilotItem } from "@/api/copilot";
import { FilterChip } from "@/design/chip";
import { Aurora, Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";
import { EmptyState, ErrorState, FullScreenLoader } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useActiveCompany } from "@/features/company/active-company";
import { ChatItem } from "@/features/copilot/chat-item";

/**
 * The AI Copilot (docs/AI_COPILOT.md): questions about the company's CRM, answered from the member's
 * own data and permissions, streamed as they are written. `?conversationId=` reopens a conversation
 * from History (`at` makes picking the same one again reload it).
 */
export default function CopilotScreen() {
  const { company } = useActiveCompany();
  const status = useCopilotStatus(company.id);

  if (status.isPending) return <FullScreenLoader label="Loading the Copilot" />;
  if (status.isError) return <ErrorState message={status.error instanceof ApiError ? status.error.message : "The Copilot did not load."} onRetry={() => status.refetch()} retrying={status.isRefetching} />;
  if (!status.data.enabled) return <EmptyState icon="sparkles" title="The Copilot is off" message={status.data.message ?? "Ask an administrator to turn on the AI Copilot."} />;
  return <Chat maxInputChars={status.data.maxInputChars ?? 4000} remaining={status.data.usage ? Math.max(0, status.data.usage.user.limit - status.data.usage.user.used) : null} />;
}

function Chat({ maxInputChars, remaining }: { maxInputChars: number; remaining: number | null }) {
  const { colors, materials } = useTheme();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const { conversationId: requested, at } = useLocalSearchParams<{ conversationId?: string; at?: string }>();
  const chat = useCopilotChat(company.id);
  const history = useCopilotConversation(company.id, requested ?? null);
  const [text, setText] = useState("");
  const list = useRef<FlatList<CopilotItem>>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  // Open the conversation chosen in History once it has loaded.
  const wanted = requested ? `${requested}:${at ?? ""}` : null;
  if (wanted && history.data && loadedFor !== wanted) {
    setLoadedFor(wanted);
    chat.load(history.data);
  }

  // Keep the newest words in view while an answer streams.
  const last = chat.items.at(-1);
  useEffect(() => {
    if (chat.items.length) requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
  }, [chat.items.length, last?.text.length, last?.cards.length]);

  function ask(question: string) {
    if (!question.trim() || chat.busy) return;
    setText("");
    void chat.send(question);
  }

  const lastQuestion = [...chat.items].reverse().find(item => item.role === "user")?.text;
  const title = history.data && loadedFor === wanted && chat.conversationId === history.data.conversation.id ? history.data.conversation.title : "Copilot";

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: materials.canvas }]} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Past conversations" hitSlop={10} onPress={() => router.push("/copilot-history")}>
                <Icon name="history" size={22} color={colors.primary} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="New conversation" hitSlop={10} disabled={chat.busy} onPress={() => { chat.reset(); setLoadedFor(wanted); }}>
                <Icon name="compose" size={22} color={chat.busy ? colors.mutedForeground : colors.primary} />
              </Pressable>
            </View>
          ),
        }}
      />
      {requested && history.isPending && loadedFor !== wanted ? <ActivityIndicator style={styles.loading} color={colors.primary} /> : null}
      <FlatList
        ref={list}
        data={chat.items}
        keyExtractor={item => item.key}
        renderItem={({ item, index }) => (
          <ChatItem item={item} onRetry={index === chat.items.length - 1 && lastQuestion ? () => ask(lastQuestion) : undefined} />
        )}
        contentContainerStyle={chat.items.length ? styles.thread : styles.emptyThread}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.welcome}>
            <Aurora colors={materials.aurora} height={260} />
            <Gradient colors={materials.brand} style={styles.welcomeIcon}><Icon name="sparkles" size={30} color={materials.brandText} /></Gradient>
            <Text variant="title2" weight="800" align="center">Ask about your business</Text>
            <Text tone="muted" align="center">Leads, follow-ups, listings, projects and matches, answered from what you can see in EstateOS. The Copilot only reads; it never changes anything.</Text>
            <View style={styles.starters}>
              {COPILOT_STARTERS.map(starter => <FilterChip key={starter} label={starter} icon="sparkles" selected={false} onPress={() => ask(starter)} />)}
            </View>
            {remaining !== null ? <Text variant="caption" tone="muted" align="center">{`${remaining.toLocaleString("en-US")} questions left for you this month.`}</Text> : null}
          </View>
        }
      />
      <View style={[styles.composer, { borderTopColor: materials.glassBorder, backgroundColor: materials.glassStrong, paddingBottom: insets.bottom + spacing[2] }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Ask the Copilot"
          placeholderTextColor={colors.mutedForeground}
          selectionColor={colors.primary}
          accessibilityLabel="Question for the Copilot"
          multiline
          maxLength={maxInputChars}
          editable={!chat.busy}
          maxFontSizeMultiplier={1.4}
          style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.input }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={chat.busy ? "Stop the answer" : "Ask"}
          accessibilityState={{ disabled: !chat.busy && !text.trim() }}
          disabled={!chat.busy && !text.trim()}
          onPress={() => (chat.busy ? chat.stop() : ask(text))}
          style={({ pressed }) => [styles.send, !chat.busy && !text.trim() ? styles.disabled : null, pressed ? styles.pressed : null]}
        >
          <Gradient colors={chat.busy ? [colors.destructive, colors.destructive] : materials.brand} style={styles.sendFill}>
            <Icon name={chat.busy ? "stop" : "send"} size={18} color={chat.busy ? "#ffffff" : materials.brandText} />
          </Gradient>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { margin: spacing[4] },
  headerActions: { flexDirection: "row", gap: spacing[4], alignItems: "center" },
  thread: { paddingVertical: spacing[3] },
  emptyThread: { flexGrow: 1 },
  welcome: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing[3], padding: spacing[6] },
  welcomeIcon: { width: 68, height: 68, borderRadius: 22, alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: spacing[2] },
  starters: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing[2], marginTop: spacing[2] },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: spacing[2], paddingHorizontal: spacing[3], paddingTop: spacing[2], borderTopWidth: StyleSheet.hairlineWidth },
  input: { ...typography.body, flex: 1, maxHeight: 140, minHeight: minTouchTarget, borderWidth: 1, borderRadius: radius.xl, paddingHorizontal: spacing[4], paddingTop: spacing[3], paddingBottom: spacing[3] },
  send: { width: minTouchTarget, height: minTouchTarget, borderRadius: minTouchTarget / 2, overflow: "hidden" },
  sendFill: { flex: 1, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
