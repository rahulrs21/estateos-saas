import { CHANNEL_LABELS, MAX_CAPTION_CHARS, STATUS_LABELS } from "@estateos/shared/inbox";
import { sendNowMessage, type MobileConversation, type MobileMessage, type SendNowOutcome } from "@estateos/shared/mobile";
import { minTouchTarget, radius, spacing, typography } from "@estateos/shared/tokens";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { attachmentPath, isConversationId, MAX_REPLY_LENGTH, useAssignConversation, useConversation, useMarkRead, useMessages, useSendFile, useSendReply } from "@/api/inbox";
import { useSession } from "@/auth/session";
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
import { formatSize, MessageBubble } from "@/features/inbox/message-bubble";
import { blockedReason } from "@/features/inbox/reply-rules";
import { dubaiDaysFrom } from "@/lib/dates";
import { kindLabel, openReceivedFile, pickAttachment, type PickedFile } from "@/lib/files";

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
  const { api } = useSession();
  const toast = useToast();
  const [opening, setOpening] = useState<string | null>(null);

  // A document, video or voice note: downloaded with the member's sign-in, then shown in the phone's viewer.
  const openFile = useCallback(async (file: MobileMessage["attachments"][number]) => {
    if (opening) return;
    setOpening(file.fileName);
    try {
      const source = await api.authorized(attachmentPath(conversation.id, file.id));
      await openReceivedFile(source, file.id, file.fileName, file.mimeType);
    } catch (error) {
      toast(error instanceof ApiError ? error.message : "This file could not be opened on this phone. Open it on the web instead.", "error");
    } finally {
      setOpening(null);
    }
  }, [api, conversation.id, opening, toast]);

  const openPhoto = useCallback((file: MobileMessage["attachments"][number]) => {
    router.push({ pathname: "/attachment", params: { conversationId: conversation.id, attachmentId: file.id, name: file.fileName, mimeType: file.mimeType } });
  }, [conversation.id]);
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
            ? <MessageBubble message={item.message} conversationId={conversation.id} onOpenFile={openFile} onOpenPhoto={openPhoto} />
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
      {opening ? (
        <View style={[styles.opening, { backgroundColor: materials.glassStrong }]} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.primary} size="small" />
          <Text variant="footnote" weight="600" numberOfLines={1}>Opening {opening}…</Text>
        </View>
      ) : null}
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
  const sendFile = useSendFile(data.companyId, data.conversation.id);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const blocked = blockedReason(data);
  const content = text.trim();
  const busy = send.isPending || sendFile.isPending;
  const canSend = Boolean(picked || content) && !busy;

  function report(outcome: SendNowOutcome) {
    const result = sendNowMessage(outcome, data.composer.sendMode);
    toast(result.message, result.tone);
  }

  function submit() {
    if (!canSend) return;
    const failed = (error: unknown) => toast(error instanceof ApiError ? error.message : picked ? "The file could not be sent. Try again." : "The reply could not be sent. Try again.", "error");
    if (picked) {
      // The typed text goes as the file's caption, as in WhatsApp.
      sendFile.mutate({ picked, caption: content }, {
        onSuccess: outcome => { report(outcome); setPicked(null); setText(""); },
        onError: failed,
      });
      return;
    }
    send.mutate({ content }, {
      // The reply is saved on the server whatever happened, so it is not sent twice from here.
      onSuccess: outcome => { report(outcome); setText(""); },
      onError: failed,
    });
  }

  async function attach(kind: "media" | "document") {
    try {
      const outcome = await pickAttachment(kind);
      if (!outcome) return;
      if (!outcome.ok) toast(outcome.message, "error");
      else setPicked(outcome.picked);
    } catch {
      toast("The file could not be read. Try another one.", "error");
    }
  }

  function chooseAttachment() {
    Alert.alert("Attach a file", "WhatsApp accepts JPEG or PNG photos (up to 5 MB), MP4 videos (16 MB), and PDF, Word, Excel or PowerPoint documents (25 MB).", [
      { text: "Photo or video", onPress: () => { void attach("media"); } },
      { text: "Document", onPress: () => { void attach("document"); } },
      { text: "Cancel", style: "cancel" },
    ]);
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
      {picked ? (
        <View style={[styles.picked, { backgroundColor: colors.card, borderColor: materials.glassBorder }]} accessible accessibilityLabel={`Attached ${kindLabel(picked.kind).toLowerCase()}: ${picked.name}, ${formatSize(picked.size)}`}>
          <View style={[styles.pickedIcon, { backgroundColor: colors.muted }]}>
            <Icon name={picked.kind === "IMAGE" ? "photo" : picked.kind === "VIDEO" ? "play" : "attachment"} size={18} color={colors.primary} />
          </View>
          <View style={styles.fill}>
            <Text variant="footnote" weight="700" numberOfLines={1}>{picked.name}</Text>
            <Text variant="caption" tone="muted">{`${kindLabel(picked.kind)} · ${formatSize(picked.size)}`}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove the attachment" hitSlop={10} disabled={busy} onPress={() => setPicked(null)}>
            <Icon name="clear" size={20} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.inputRow}>
        {data.composer.media && !picked ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Attach a photo, video or document"
            hitSlop={6}
            disabled={busy}
            onPress={chooseAttachment}
            style={({ pressed }) => [styles.tool, { borderColor: colors.input }, pressed ? styles.pressed : null]}
          >
            <Icon name="attachment" size={20} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
        {data.composer.templates && !picked ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose a WhatsApp template"
            hitSlop={6}
            disabled={busy}
            onPress={openTemplates}
            style={({ pressed }) => [styles.tool, { borderColor: colors.input }, pressed ? styles.pressed : null]}
          >
            <Icon name="template" size={20} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={picked ? "Add a caption (optional)" : data.conversation.channel === "EMAIL" ? "Write an email reply" : "Write a message"}
          placeholderTextColor={colors.mutedForeground}
          selectionColor={colors.primary}
          accessibilityLabel={picked ? "Caption" : "Reply"}
          multiline
          maxLength={picked ? MAX_CAPTION_CHARS : MAX_REPLY_LENGTH}
          editable={!busy}
          maxFontSizeMultiplier={1.4}
          style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.input }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={data.composer.approvalRequired ? "Send for approval" : "Send"}
          accessibilityState={{ disabled: !canSend, busy }}
          disabled={!canSend}
          onPress={submit}
          style={({ pressed }) => [styles.send, !canSend && !busy ? styles.disabled : null, pressed ? styles.pressed : null]}
        >
          <Gradient colors={materials.brand} style={styles.sendFill}>
            {busy ? <ActivityIndicator color={materials.brandText} /> : <Icon name="send" size={18} color={materials.brandText} />}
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
  tool: { width: minTouchTarget, height: minTouchTarget, borderRadius: minTouchTarget / 2, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  picked: { flexDirection: "row", alignItems: "center", gap: spacing[3], padding: spacing[2] + 2, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  pickedIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  opening: { position: "absolute", top: spacing[3], alignSelf: "center", flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[4], paddingVertical: spacing[2], borderRadius: 999 },
});
