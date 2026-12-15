import { COPILOT_STARTERS } from "@estateos/shared/mobile";
import { useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { copilotKeys, useCopilotChat, useCopilotConversation, useCopilotConversationLoader, useCopilotStatus, type CopilotItem } from "@/api/copilot";
import { HeaderButton } from "@/components/ui/buttons";
import { Composer, SuggestionChip } from "@/components/ui/chat";
import { GroupedSection } from "@/components/ui/grouped-section";
import { LargeTitleHeader } from "@/components/ui/large-title-screen";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useToast } from "@/design/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { AskAiItem } from "@/features/copilot/ask-ai-items";
import { allowanceLine } from "@/features/copilot/ask-ai-model";
import { useVoiceMode } from "@/features/voice/use-voice-mode";
import { VoiceOverlay } from "@/features/voice/voice-overlay";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

const IOS = Platform.OS === "ios";

/**
 * 07 Ask AI (DESIGN_SPEC.md, section 4): the web Copilot's chat (docs/AI_COPILOT.md), answered from
 * the member's own data and permissions, streamed as it is written. `?conversationId=&at=` reopens
 * a conversation from History; `?voice=1` starts in voice mode.
 */
export default function AskAiScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const status = useCopilotStatus(company.id);

  const header = (
    <Stack.Screen options={{
      headerLeft: () => <HeaderButton title="History" onPress={() => router.push("/copilot-history")} />,
    }} />
  );

  if (!status.data) {
    return (
      <View style={[styles.fill, styles.padded, { backgroundColor: colors.groupedBackground }]}>
        {header}
        {IOS ? null : <LargeTitleHeader title="Ask AI" />}
        {status.isError ? (
          <GroupedSection footer={status.error instanceof ApiError ? status.error.message : "Ask AI did not load."}>
            <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void status.refetch(); }} />
          </GroupedSection>
        ) : <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading Ask AI" />}
      </View>
    );
  }
  if (!status.data.enabled) {
    return (
      <View style={[styles.fill, styles.padded, { backgroundColor: colors.groupedBackground }]}>
        {header}
        {IOS ? null : <LargeTitleHeader title="Ask AI" />}
        <GroupedSection footer={status.data.message ?? "An owner or administrator can turn on EstateOS AI on the web."}>
          <ListRow title="Ask AI is off" titleColor="secondaryLabel" />
        </GroupedSection>
      </View>
    );
  }
  const usage = status.data.usage ? { used: status.data.usage.user.used, limit: status.data.usage.user.limit } : null;
  return (
    <Chat
      subtitle={allowanceLine(company.name, usage)}
      maxInputChars={status.data.maxInputChars ?? 4000}
      voiceEnabled={status.data.voice?.enabled ?? false}
    />
  );
}

function Chat({ subtitle, maxInputChars, voiceEnabled }: { subtitle: string; maxInputChars: number; voiceEnabled: boolean }) {
  const colors = useColors();
  const { company } = useActiveCompany();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { conversationId: requested, at, voice: voiceRequested } = useLocalSearchParams<{ conversationId?: string; at?: string; voice?: string }>();
  const chat = useCopilotChat(company.id);
  const history = useCopilotConversation(company.id, requested ?? null);
  const loadConversation = useCopilotConversationLoader(company.id);
  const list = useRef<FlatList<CopilotItem>>(null);
  const [text, setText] = useState("");
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const shown = Keyboard.addListener(IOS ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
    const hidden = Keyboard.addListener(IOS ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);

  // Voice mode: the same chat, spoken. Each saved turn refreshes History and the allowance; closing
  // voice mode shows the spoken exchanges here.
  const startInVoice = voiceRequested === "1" && voiceEnabled;
  const [voiceOpen, setVoiceOpen] = useState(startInVoice);
  const [voiceConversationId, setVoiceConversationId] = useState<string | null>(null);
  const onVoiceTurnSaved = useCallback((id: string) => {
    setVoiceConversationId(id);
    void queryClient.invalidateQueries({ queryKey: copilotKeys.conversations(company.id) });
    void queryClient.invalidateQueries({ queryKey: copilotKeys.status(company.id) });
  }, [company.id, queryClient]);
  const voice = useVoiceMode({ companyId: company.id, conversationId: voiceConversationId ?? chat.conversationId, onTurnSaved: onVoiceTurnSaved });

  const voiceStarted = useRef(false);
  useEffect(() => {
    if (voiceStarted.current || voiceRequested !== "1") return;
    voiceStarted.current = true;
    if (startInVoice) void voice.start();
    else toast("Voice mode is not set up on the server yet. Type your question instead.", "error");
  }, [startInVoice, voiceRequested, voice, toast]);

  const openVoice = () => {
    if (chat.busy || voiceOpen) return;
    Keyboard.dismiss();
    setVoiceConversationId(null);
    setVoiceOpen(true);
    void voice.start();
  };
  const closeVoice = () => {
    voice.end();
    setVoiceOpen(false);
    const saved = voiceConversationId;
    setVoiceConversationId(null);
    if (saved) loadConversation(saved).then(chat.load, () => toast("The spoken conversation is saved. Open it from History.", "error"));
  };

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

  const ask = (question: string) => {
    if (!question.trim() || chat.busy) return;
    setText("");
    void chat.send(question);
  };
  const lastQuestion = [...chat.items].reverse().find(item => item.role === "user")?.text;

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.groupedBackground }]} behavior={IOS ? "padding" : undefined}>
      <Stack.Screen options={{
        headerLeft: () => <HeaderButton title="History" onPress={() => router.push("/copilot-history")} />,
        headerRight: () => (
          <HeaderButton symbol="compose" accessibilityLabel="New chat" disabled={chat.busy} onPress={() => { chat.reset(); setLoadedFor(wanted); setText(""); }} />
        ),
      }} />
      <FlatList
        ref={list}
        data={chat.items}
        keyExtractor={item => item.key}
        renderItem={({ item, index }) => (
          <AskAiItem item={item} onRetry={index === chat.items.length - 1 && lastQuestion ? () => ask(lastQuestion) : undefined} />
        )}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.thread}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={(
          <View style={styles.header}>
            {IOS ? <Text variant="footnote" color="secondaryLabel" style={styles.subtitle}>{subtitle}</Text> : <LargeTitleHeader title="Ask AI" subtitle={subtitle} />}
            {requested && history.isPending && loadedFor !== wanted ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the conversation" /> : null}
          </View>
        )}
        ListEmptyComponent={(
          <Text variant="subhead" color="secondaryLabel" style={styles.intro}>
            Ask about leads, follow-ups, listings, projects and matches. Answers come from what you can see in EstateOS; nothing is changed.
          </Text>
        )}
      />
      <SafeAreaView edges={keyboard ? [] : ["bottom"]} style={[styles.pinned, { backgroundColor: colors.groupedBackground }]}>
        {chat.busy ? null : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
            {COPILOT_STARTERS.map(starter => <SuggestionChip key={starter} label={starter} onPress={() => ask(starter)} />)}
          </ScrollView>
        )}
        <Composer
          variant="ai"
          value={text}
          onChangeText={setText}
          placeholder="Ask about leads, listings, tasks"
          accessibilityLabel="Ask EstateOS AI"
          maxLength={maxInputChars}
          editable={!chat.busy}
          sending={chat.busy}
          onStop={chat.stop}
          onSend={() => ask(text)}
          onMic={voiceEnabled && !chat.busy ? openVoice : undefined}
        />
      </SafeAreaView>
      {voiceOpen ? (
        <VoiceOverlay
          state={voice.state}
          caption={voice.caption}
          notice={voice.notice}
          cards={voice.cards}
          muted={voice.muted}
          getLevel={voice.getLevel}
          onOrbPress={() => { if (voice.state === "idle") void voice.start(); else voice.tap(); }}
          onToggleMute={voice.toggleMute}
          onEnd={closeVoice}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  padded: { padding: space.screen, gap: space.groupGap },
  loading: { marginTop: 48 },
  thread: { paddingHorizontal: space.screen, paddingBottom: 16, gap: 12 },
  header: { gap: 8 },
  subtitle: { marginHorizontal: 4, marginTop: -4 },
  intro: { marginTop: 16, marginHorizontal: 4 },
  pinned: { paddingHorizontal: space.screen, paddingTop: 8, paddingBottom: 10, gap: 8 },
  chips: { gap: 8 },
});
