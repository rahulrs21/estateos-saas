import { CHANNEL_LABELS, MAX_CAPTION_CHARS } from "@estateos/shared/inbox";
import { sendNowMessage, type MobileConversation, type MobileMessage, type SendNowOutcome } from "@estateos/shared/mobile";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import {
  attachmentPath, isConversationId, MAX_REPLY_LENGTH, useAssignConversation, useConversation, useDraftReply, useMarkRead, useMessages, useSendFile, useSendReply,
} from "@/api/inbox";
import { useInboxCounts } from "@/api/queries";
import { useSession } from "@/auth/session";
import { useActionSheet, type SheetAction } from "@/components/ui/action-sheet";
import { TintedButton } from "@/components/ui/buttons";
import { Composer, SuggestedRepliesLabel, SuggestedReplyChip } from "@/components/ui/chat";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { placeCall } from "@/features/calls/place-call";
import { useActiveCompany } from "@/features/company/active-company";
import { ChatHeader } from "@/features/inbox/chat-header";
import { ChatMessage } from "@/features/inbox/chat-message";
import { chatInitials, formatSize, systemLine, threadRows, type ThreadRow } from "@/features/inbox/chat-model";
import { blockedReason } from "@/features/inbox/reply-rules";
import { callUrl } from "@/lib/contact";
import { explainCameraAccess } from "@/lib/camera-access";
import { attachPhoto, kindLabel, openReceivedFile, pickAttachment, type PickedFile, type PickOutcome } from "@/lib/files";
import { photosAvailable, takePhoto } from "@/lib/photos";
import { cardEdge, groundStyle, useColors, useScheme } from "@/theme";
import { radius, space } from "@/theme/tokens";

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/**
 * 06 Chat in the rich look: the green header with the person, the thread on a rounded sheet over
 * it (white incoming bubbles, green outgoing), and a white message bar at the bottom.
 */
export default function ChatScreen() {
  const colors = useColors();
  const { conversationId = "" } = useLocalSearchParams<{ conversationId: string }>();
  const { company } = useActiveCompany();
  const conversation = useConversation(company.id, conversationId);
  const unavailable = !isConversationId(conversationId) || (conversation.error instanceof ApiError && (conversation.error.status === 404 || conversation.error.status === 400));

  if (unavailable || !conversation.data) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        <ChatHeader title="Conversation" subtitle={null} initials={null} unread={0} onBack={() => router.back()} onOpenPerson={() => undefined} personHint="" onCall={null} />
        <View style={[styles.sheet, styles.state, groundStyle(colors)]}>
          {unavailable ? (
            <GroupedSection footer="It may have been removed, or it is no longer shared with you.">
              <ListRow title="This conversation is unavailable" titleColor="secondaryLabel" />
            </GroupedSection>
          ) : conversation.isError ? (
            <GroupedSection footer={reason(conversation.error, "This conversation did not load.")}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void conversation.refetch(); }} />
            </GroupedSection>
          ) : <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading conversation" />}
        </View>
      </View>
    );
  }
  return <Thread data={conversation.data} />;
}

function Thread({ data }: { data: MobileConversation }) {
  const colors = useColors();
  const { conversation, permissions } = data;
  const { api } = useSession();
  const toast = useToast();
  const messages = useMessages(data.companyId, conversation.id);
  const markRead = useMarkRead(data.companyId, conversation.id);
  const assign = useAssignConversation(data.companyId, conversation.id);
  const unread = useInboxCounts(data.companyId).data?.UNREAD ?? 0;
  const { show, sheet } = useActionSheet();
  const [opening, setOpening] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  // Opening the conversation reads it, as on the web; once per visit.
  const marked = useRef(false);
  useEffect(() => {
    if (conversation.unreadCount > 0 && !marked.current) {
      marked.current = true;
      markRead.mutate();
    }
  }, [conversation.unreadCount, markRead]);

  const rows = useMemo(() => threadRows(messages.data?.pages ?? [], now), [messages.data, now]);
  const line = systemLine(conversation, now);

  // A document, video or voice note: downloaded with the member's sign-in, then shown in the phone's viewer.
  const openFile = useCallback(async (file: MobileMessage["attachments"][number]) => {
    if (opening) return;
    setOpening(file.fileName);
    try {
      const source = await api.authorized(attachmentPath(conversation.id, file.id));
      await openReceivedFile(source, file.id, file.fileName, file.mimeType);
    } catch (error) {
      toast(reason(error, "This file could not be opened on this phone. Open it on the web instead."), "error");
    } finally {
      setOpening(null);
    }
  }, [api, conversation.id, opening, toast]);
  const openPhoto = useCallback((file: MobileMessage["attachments"][number]) => {
    router.push({ pathname: "/attachment", params: { conversationId: conversation.id, attachmentId: file.id, name: file.fileName, mimeType: file.mimeType } });
  }, [conversation.id]);

  const call = conversation.channel === "WHATSAPP" ? callUrl(conversation.customerIdentity) : null;
  const details = () => router.push({ pathname: "/conversation-manage", params: { conversationId: conversation.id } });
  const openPerson = conversation.lead
    ? () => router.push({ pathname: "/lead/[leadId]", params: { leadId: conversation.lead!.id } })
    : details;

  const renderItem = useCallback(({ item }: { item: ThreadRow }) => (item.kind === "message"
    ? <ChatMessage message={item.message} status={item.status} conversationId={conversation.id} email={conversation.channel === "EMAIL"} onOpenFile={openFile} onOpenPhoto={openPhoto} />
    : (
      <View style={[styles.dayPill, { backgroundColor: colors.circleFill }]}>
        <Text variant="caption" color="tint" weight="600" accessibilityRole="header">{item.label}</Text>
      </View>
    )), [colors.circleFill, conversation.channel, conversation.id, openFile, openPhoto]);

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.groupedBackground }]} behavior="padding">
      <ChatHeader
        title={conversation.title}
        subtitle={CHANNEL_LABELS[conversation.channel]}
        initials={chatInitials(conversation.title)}
        unread={unread}
        onBack={() => router.back()}
        onOpenPerson={openPerson}
        personHint={conversation.lead ? "Opens the lead" : "Shows the conversation's details"}
        onCall={call ? () => placeCall({ subject: conversation.lead ? { kind: "LEAD", id: conversation.lead.id } : null, name: conversation.title, phone: conversation.customerIdentity }) : null}
      />
      <View style={[styles.sheet, groundStyle(colors)]}>
        {messages.isPending ? (
          <View style={styles.state}><ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading messages" /></View>
        ) : messages.isError && !rows.length ? (
          <View style={styles.state}>
            <GroupedSection footer={reason(messages.error, "The messages did not load.")}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void messages.refetch(); }} />
            </GroupedSection>
          </View>
        ) : (
          <FlatList
            inverted
            data={rows}
            keyExtractor={row => row.key}
            renderItem={renderItem}
            onEndReachedThreshold={0.4}
            onEndReached={() => {
              if (messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
            }}
            // The top of the thread (the list is inverted): how the customer wrote, and WhatsApp's reply window.
            ListFooterComponent={messages.isFetchingNextPage ? <ActivityIndicator style={styles.spinner} color={colors.secondaryLabel} /> : messages.hasNextPage ? undefined : (
              <View style={[styles.systemLine, { backgroundColor: colors.circleFill }]} accessible accessibilityLabel={[line.channel, line.when, line.window].filter(Boolean).join(", ")}>
                <Text variant="caption2" color="secondaryLabel" weight="400" style={styles.center}>
                  <Text variant="caption2" color="secondaryLabel" weight="600">{line.channel}</Text>{` · ${line.when}`}
                </Text>
                {line.window ? <Text variant="caption2" color="secondaryLabel" weight="400" style={styles.center}>{line.window}</Text> : null}
              </View>
            )}
            ListEmptyComponent={<Text variant="footnote" color="secondaryLabel" style={styles.empty}>No messages yet.</Text>}
            contentContainerStyle={styles.thread}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
          />
        )}
        {opening ? (
          <View style={[styles.opening, { backgroundColor: colors.tabBarBg }]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.secondaryLabel} size="small" />
            <Text variant="footnote" weight="600" numberOfLines={1}>Opening {opening}…</Text>
          </View>
        ) : null}
        <ChatComposer
          data={data}
          onMore={extra => show({
            actions: [
              ...extra,
              ...(permissions.takeForSelf && !permissions.assignOthers && conversation.assignee?.id !== permissions.me
                ? [{ label: "Assign to Me", onPress: () => assign.mutate({ data, change: permissions.me }) }]
                : []),
              { label: "Conversation Details", onPress: details },
            ],
          })}
        />
      </View>
      {sheet}
    </KeyboardAvoidingView>
  );
}

/** The bottom of Chat: suggested replies, then "+" and the message box (or why it is closed). */
function ChatComposer({ data, onMore }: { data: MobileConversation; onMore: (actions: SheetAction[]) => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const send = useSendReply(data.companyId, data.conversation.id);
  const sendFile = useSendFile(data.companyId, data.conversation.id);
  const draft = useDraftReply(data.companyId, data.conversation.id);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  const blocked = blockedReason(data);
  const content = text.trim();
  const busy = send.isPending || sendFile.isPending;
  const openTemplates = () => router.push({ pathname: "/conversation-template", params: { conversationId: data.conversation.id } });

  const report = (outcome: SendNowOutcome) => {
    const result = sendNowMessage(outcome, data.composer.sendMode);
    toast(result.message, result.tone);
  };

  const submit = () => {
    if (busy || !(picked || content)) return;
    const failed = (error: unknown) => toast(reason(error, picked ? "The file could not be sent. Try again." : "The reply could not be sent. Try again."), "error");
    if (picked) {
      // The typed text goes as the file's caption, as in WhatsApp.
      sendFile.mutate({ picked, caption: content }, { onSuccess: outcome => { report(outcome); setPicked(null); setText(""); }, onError: failed });
      return;
    }
    // The reply is saved on the server whatever happened, so it is not sent twice from here.
    send.mutate({ content }, { onSuccess: outcome => { report(outcome); setText(""); }, onError: failed });
  };

  const attached = (outcome: PickOutcome) => {
    if (!outcome) return;
    if (!outcome.ok) toast(outcome.message, "error");
    else setPicked(outcome.picked);
  };

  const attach = async (kind: "media" | "document") => {
    try {
      attached(await pickAttachment(kind));
    } catch {
      toast("The file could not be read. Try another one.", "error");
    }
  };

  const photograph = async () => {
    try {
      const outcome = await takePhoto();
      if (outcome.status === "denied") explainCameraAccess(outcome.settings);
      else if (outcome.status === "ok" && outcome.photos[0]) attached(attachPhoto(outcome.photos[0]));
    } catch {
      toast("The photo could not be used. Try again.", "error");
    }
  };

  const askForDraft = () => draft.mutate(undefined, {
    onSuccess: result => {
      if (result.draft) setText(result.draft.slice(0, MAX_REPLY_LENGTH));
      else toast("Claude had no reply to suggest for this conversation.");
    },
    onError: error => {
      if (error instanceof ApiError && error.code === "INBOX_AI_DISABLED") setDraftUnavailable(true);
      toast(reason(error, "A reply could not be drafted. Try again."), "error");
    },
  });

  const more = () => onMore([
    ...(data.composer.media && !picked ? [
      ...(photosAvailable() ? [{ label: "Take Photo", onPress: () => { void photograph(); } }] : []),
      { label: "Photo or Video", onPress: () => { void attach("media"); } },
      { label: "Document", onPress: () => { void attach("document"); } },
    ] : []),
    ...(data.composer.templates ? [{ label: "WhatsApp Template", onPress: openTemplates }] : []),
  ]);

  const notes = [
    data.composer.approvalRequired ? "Replies go for approval before they are sent." : null,
    data.openReplies ? `${data.openReplies} unsent ${data.openReplies === 1 ? "reply is" : "replies are"} in Replies on the web.` : null,
  ].filter(Boolean).join(" ");

  return (
    <View style={[styles.composer, { paddingBottom: insets.bottom + 10, backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.composerShadow)]}>
      {blocked ? (
        <View style={[styles.blocked, { backgroundColor: colors.circleFill }]}>
          <Text variant="footnote" color="secondaryLabel">{blocked.text}</Text>
          <View style={styles.blockedButtons}>
            {blocked.template ? <TintedButton title="Choose a Template" size="inline" grow onPress={openTemplates} /> : null}
            <TintedButton title="More" size="inline" grow={!blocked.template} onPress={() => onMore([])} />
          </View>
        </View>
      ) : (
        <>
          {!content && !picked && !draftUnavailable ? (
            <View style={styles.suggestions}>
              <SuggestedRepliesLabel />
              <View style={styles.row}>
                {draft.isPending ? (
                  <View style={styles.drafting} accessibilityLiveRegion="polite">
                    <ActivityIndicator color={colors.secondaryLabel} size="small" />
                    <Text variant="subhead" color="secondaryLabel">Drafting a reply…</Text>
                  </View>
                ) : <SuggestedReplyChip label="Draft a Reply" flex={1} onPress={askForDraft} />}
              </View>
            </View>
          ) : null}
          {notes ? <Text variant="caption" color="secondaryLabel" style={styles.note}>{notes}</Text> : null}
          {picked ? (
            <View style={[styles.picked, { backgroundColor: colors.inset }]} accessible accessibilityLabel={`Attached ${kindLabel(picked.kind).toLowerCase()}: ${picked.name}, ${formatSize(picked.size)}`}>
              <Glyph name={picked.kind === "IMAGE" ? "photo" : picked.kind === "VIDEO" ? "play" : "doc"} size={20} color={colors.tint} />
              <View style={styles.fill}>
                <Text variant="subhead" weight="600" numberOfLines={1}>{picked.name}</Text>
                <Text variant="caption" color="secondaryLabel">{`${kindLabel(picked.kind)} · ${formatSize(picked.size)}`}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Remove the attachment" hitSlop={12} disabled={busy} onPress={() => setPicked(null)}>
                <Glyph name="clear" size={20} color={colors.placeholder} />
              </Pressable>
            </View>
          ) : null}
          <Composer
            inputRef={input}
            value={text}
            onChangeText={setText}
            placeholder={picked ? "Add a caption" : data.conversation.channel === "EMAIL" ? "Email" : data.conversation.channel === "WHATSAPP" ? "WhatsApp" : "Message"}
            accessibilityLabel={picked ? "Caption" : "Reply"}
            maxLength={picked ? MAX_CAPTION_CHARS : MAX_REPLY_LENGTH}
            editable={!busy}
            sending={busy}
            sendEnabled={Boolean(picked || content)}
            onSend={submit}
            onAttach={more}
            onMic={() => input.current?.focus()}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flex: 1, padding: space.screen, paddingTop: 24 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  thread: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 18 },
  dayPill: { alignSelf: "center", marginVertical: 10, paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill },
  empty: { textAlign: "center", paddingVertical: 10 },
  systemLine: { alignSelf: "center", maxWidth: "90%", marginTop: 8, marginBottom: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16, borderCurve: "continuous", gap: 2 },
  center: { textAlign: "center" },
  spinner: { margin: 16 },
  opening: { position: "absolute", top: 16, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  composer: { paddingTop: 12, paddingHorizontal: 14, gap: 10, borderTopLeftRadius: radius.richCard, borderTopRightRadius: radius.richCard, borderCurve: "continuous" },
  composerShadow: { shadowColor: "#102A34", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: -4 }, elevation: 8 },
  suggestions: { gap: 6 },
  row: { flexDirection: "row", gap: 6 },
  drafting: { flex: 1, height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  note: { paddingHorizontal: 4 },
  picked: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 14 },
  blocked: { gap: 10, padding: 14, borderRadius: 18, borderCurve: "continuous" },
  blockedButtons: { flexDirection: "row", gap: 8 },
});
