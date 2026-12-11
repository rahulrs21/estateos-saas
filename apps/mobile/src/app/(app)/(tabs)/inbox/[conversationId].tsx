import { CHANNEL_LABELS, STATUS_LABELS } from "@estateos/shared/inbox";
import { sendNowMessage, type MobileConversation, type MobileMessage } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing, typography } from "@estateos/shared/tokens";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { isConversationId, MAX_REPLY_LENGTH, useAssignConversation, useConversation, useMarkRead, useMessages, useSendReply } from "@/api/inbox";
import { Button } from "@/design/button";
import { Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";
import { Skeleton } from "@/design/skeleton";
import { EmptyState, ErrorState, OfflineBanner } from "@/design/states";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { CHANNEL_ICONS } from "@/features/inbox/conversation-row";
import { MessageBubble } from "@/features/inbox/message-bubble";
import { blockedReason } from "@/features/inbox/reply-rules";
import { dubaiDaysFrom } from "@/lib/dates";

type Row = { kind: "message"; message: MobileMessage } | { kind: "day"; key: string; label: string };

export default function ConversationScreen() {
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const conversation = useConversation(company.id, conversationId);
  const unavailable = !isConversationId(conversationId) || (conversation.error instanceof ApiError && (conversation.error.status === 404 || conversation.error.status === 400));

  if (unavailable) {
    return (
      <EmptyState
        icon="inbox"
        title="This conversation is unavailable"
        message="It may have been removed, or it is no longer shared with you."
        action={<Button title="Back to inbox" variant="secondary" block={false} onPress={() => router.back()} />}
      />
    );
  }
  if (!conversation.data) {
    return conversation.isError
      ? <ErrorState message={conversation.error instanceof ApiError ? conversation.error.message : "This conversation did not load."} onRetry={() => conversation.refetch()} retrying={conversation.isRefetching} />
      : <View style={styles.loading}><Skeleton height={56} rounded={radius.lg} /><Skeleton height={56} width="70%" rounded={radius.lg} /><Skeleton height={56} width="60%" rounded={radius.lg} /></View>;
  }
  return <Thread data={conversation.data} />;
}

function Thread({ data }: { data: MobileConversation }) {
  const { colors, materials } = useTheme();
  const { conversation } = data;
  const messages = useMessages(data.companyId, conversation.id);
  const markRead = useMarkRead(data.companyId, conversation.id);
  const marked = useRef(false);

  // Opening the conversation reads it, as on the web; once per visit.
  useEffect(() => {
    if (conversation.unreadCount > 0 && !marked.current) {
      marked.current = true;
      markRead.mutate();
    }
  }, [conversation.unreadCount, markRead]);

  // Newest first for the inverted list, with a day label above each Dubai day.
  const rows = useMemo<Row[]>(() => {
    const ordered = (messages.data?.pages ?? []).flatMap(page => page.messages.slice().reverse());
    const result: Row[] = [];
    ordered.forEach((message, index) => {
      result.push({ kind: "message", message });
      const older = ordered[index + 1];
      const day = dayKey(message.createdAt);
      if (!older || dayKey(older.createdAt) !== day) result.push({ kind: "day", key: `day-${day}`, label: dayLabel(message.createdAt) });
    });
    return result;
  }, [messages.data]);

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: materials.canvas }]} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <Stack.Screen
        options={{
          title: conversation.title,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Conversation details"
              accessibilityHint="Customer, status, priority, assignment and notes"
              hitSlop={12}
              onPress={() => router.push({ pathname: "/conversation-manage", params: { conversationId: conversation.id } })}
            >
              <Text tone="primary" weight="600">Details</Text>
            </Pressable>
          ),
        }}
      />
      <Header data={data} />
      <View style={styles.banner}><OfflineBanner /></View>
      {messages.isPending ? (
        <View style={styles.fill}><ActivityIndicator style={styles.spinner} color={colors.primary} /></View>
      ) : messages.isError && !rows.length ? (
        <ErrorState message={messages.error instanceof ApiError ? messages.error.message : "The messages did not load."} onRetry={() => messages.refetch()} retrying={messages.isRefetching} />
      ) : (
        <FlatList
          inverted
          data={rows}
          keyExtractor={row => (row.kind === "message" ? row.message.id : row.key)}
          renderItem={({ item }) => item.kind === "message"
            ? <MessageBubble message={item.message} />
            : <Text variant="caption" tone="muted" align="center" style={styles.day} accessibilityRole="header">{item.label}</Text>}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
          }}
          ListFooterComponent={messages.isFetchingNextPage ? <ActivityIndicator style={styles.spinner} color={colors.primary} /> : undefined}
          ListEmptyComponent={<Text tone="muted" align="center" style={styles.day}>No messages yet.</Text>}
          contentContainerStyle={styles.thread}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
        />
      )}
      <Composer data={data} />
    </KeyboardAvoidingView>
  );
}

function Header({ data }: { data: MobileConversation }) {
  const { colors } = useTheme();
  const { conversation, permissions } = data;
  const assign = useAssignConversation(data.companyId, conversation.id);
  // Agents take an unowned or someone else's visible conversation for themselves in one tap, as on the web.
  const canTake = permissions.takeForSelf && !permissions.assignOthers;
  const facts = [
    CHANNEL_LABELS[conversation.channel],
    conversation.customerIdentity !== conversation.title ? conversation.customerIdentity : null,
    STATUS_LABELS[conversation.status],
    conversation.assignee ? `Assigned to ${conversation.assignee.name}` : "Unassigned",
  ].filter(Boolean).join(" · ");
  return (
    <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.headerLine}>
        <Icon name={CHANNEL_ICONS[conversation.channel]} size={14} color={colors.mutedForeground} />
        <Text variant="footnote" tone="muted" numberOfLines={2} style={styles.fill}>{facts}</Text>
      </View>
      {conversation.subject ? <Text variant="footnote" weight="600" numberOfLines={1}>{conversation.subject}</Text> : null}
      {conversation.lead ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open lead ${conversation.lead.name}`}
          onPress={() => router.navigate({ pathname: "/leads/[leadId]", params: { leadId: conversation.lead!.id } })}
          style={({ pressed }) => [styles.leadLink, { backgroundColor: colors.muted }, pressed ? styles.pressed : null]}
        >
          <Icon name="leads" size={14} color={colors.primary} />
          <Text variant="footnote" tone="primary" weight="600" numberOfLines={1}>Lead: {conversation.lead.name}</Text>
        </Pressable>
      ) : null}
      {conversation.adHeadline ? <Text variant="caption" tone="muted" numberOfLines={1}>From an ad: {conversation.adHeadline}</Text> : null}
      {canTake ? (
        <Button title="Assign to me" variant="secondary" block={false} loading={assign.isPending} onPress={() => assign.mutate({ data, change: permissions.me })} />
      ) : null}
    </View>
  );
}

function Composer({ data }: { data: MobileConversation }) {
  const { colors, materials } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const send = useSendReply(data.companyId, data.conversation.id);
  const [text, setText] = useState("");
  const blocked = blockedReason(data);
  const content = text.trim();

  function submit() {
    if (!content || send.isPending) return;
    send.mutate({ content }, {
      onSuccess: outcome => {
        const result = sendNowMessage(outcome, data.composer.sendMode);
        toast(result.message, result.tone);
        // The reply is saved on the server whatever happened, so it is not sent twice from here.
        setText("");
      },
      onError: error => toast(error instanceof ApiError ? error.message : "The reply could not be sent. Try again.", "error"),
    });
  }

  const openTemplates = () => router.push({ pathname: "/conversation-template", params: { conversationId: data.conversation.id } });

  if (blocked) {
    return (
      <View style={[styles.blocked, { borderTopColor: colors.border, backgroundColor: colors.muted, paddingBottom: insets.bottom + spacing[3] }]}>
        <View style={styles.blockedText} accessibilityRole="text">
          <Icon name={blocked.icon} size={16} color={colors.mutedForeground} />
          <Text variant="footnote" tone="muted" style={styles.fill}>{blocked.text}</Text>
        </View>
        {blocked.template ? <Button title="Choose a template" variant="secondary" onPress={openTemplates} /> : null}
      </View>
    );
  }

  return (
    <View style={[styles.composer, { borderTopColor: materials.glassBorder, backgroundColor: materials.glassStrong, paddingBottom: insets.bottom + spacing[2] }]}>
      {data.composer.approvalRequired || data.openReplies ? (
        <Text variant="caption" tone="muted" style={styles.composerNote}>
          {[data.composer.approvalRequired ? "Replies go for approval before they are sent." : null, data.openReplies ? `${data.openReplies} unsent ${data.openReplies === 1 ? "reply is" : "replies are"} in Replies on the web.` : null].filter(Boolean).join(" ")}
        </Text>
      ) : null}
      <View style={styles.inputRow}>
        {data.composer.templates ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose a WhatsApp template"
            hitSlop={6}
            onPress={openTemplates}
            style={({ pressed }) => [styles.template, { borderColor: colors.input }, pressed ? styles.pressed : null]}
          >
            <Icon name="template" size={20} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={data.conversation.channel === "EMAIL" ? "Write an email reply" : "Write a message"}
          placeholderTextColor={colors.mutedForeground}
          selectionColor={colors.primary}
          accessibilityLabel="Reply"
          multiline
          maxLength={MAX_REPLY_LENGTH}
          editable={!send.isPending}
          maxFontSizeMultiplier={1.4}
          style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.input }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={data.composer.approvalRequired ? "Send for approval" : "Send"}
          accessibilityState={{ disabled: !content || send.isPending, busy: send.isPending }}
          disabled={!content || send.isPending}
          onPress={submit}
          style={({ pressed }) => [styles.send, !content ? styles.disabled : null, pressed ? styles.pressed : null]}
        >
          <Gradient colors={materials.brand} style={styles.sendFill}>
            {send.isPending ? <ActivityIndicator color={materials.brandText} /> : <Icon name="send" size={18} color={materials.brandText} />}
          </Gradient>
        </Pressable>
      </View>
    </View>
  );
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "long", day: "numeric", month: "long" });
const dayKey = (value: string) => new Date(Date.parse(value) + 4 * 3_600_000).toISOString().slice(0, 10);
function dayLabel(value: string) {
  const days = dubaiDaysFrom(value);
  if (days === 0) return "Today";
  if (days === -1) return "Yesterday";
  return DAY_FORMAT.format(new Date(value)).replace(",", "");
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { padding: spacing[4], gap: spacing[3] },
  spinner: { margin: spacing[4] },
  banner: { paddingHorizontal: spacing[4] },
  header: { paddingHorizontal: spacing[4], paddingBottom: spacing[3], gap: spacing[2], borderBottomWidth: StyleSheet.hairlineWidth },
  headerLine: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  leadLink: { flexDirection: "row", alignItems: "center", gap: spacing[2], alignSelf: "flex-start", borderRadius: radius.full, paddingHorizontal: spacing[3], minHeight: 32 },
  thread: { paddingVertical: spacing[3] },
  day: { paddingVertical: spacing[3] },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing[3], paddingTop: spacing[2], gap: spacing[1] },
  composerNote: { paddingHorizontal: spacing[1] },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing[2] },
  input: { ...typography.body, flex: 1, maxHeight: 140, minHeight: minTouchTarget, borderWidth: 1, borderRadius: radius.xl, paddingHorizontal: spacing[4], paddingTop: spacing[3], paddingBottom: spacing[3] },
  send: { width: minTouchTarget, height: minTouchTarget, borderRadius: minTouchTarget / 2, overflow: "hidden" },
  sendFill: { flex: 1, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  blocked: { gap: spacing[3], borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing[4], paddingTop: spacing[3] },
  blockedText: { flexDirection: "row", gap: spacing[2], alignItems: "flex-start" },
  template: { width: minTouchTarget, height: minTouchTarget, borderRadius: minTouchTarget / 2, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
