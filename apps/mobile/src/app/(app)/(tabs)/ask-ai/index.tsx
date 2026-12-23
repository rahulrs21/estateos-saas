import { COPILOT_STARTERS } from "@estateos/shared/mobile";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { copilotKeys, useCopilotChat, useCopilotConversation, useCopilotConversationLoader, useCopilotStatus, type CopilotItem } from "@/api/copilot";
import { Composer, SuggestionChip } from "@/components/ui/chat";
import { useTabBarSpace } from "@/components/ui/floating-tab-bar";
import { GlassTarget } from "@/components/ui/glass-target";
import { Glyph } from "@/components/ui/glyph";
import { GroupedSection } from "@/components/ui/grouped-section";
import { HeroButton, HeroHeader } from "@/components/ui/hero-header";
import { ListRow } from "@/components/ui/list-row";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { AskAiItem } from "@/features/copilot/ask-ai-items";
import { allowanceLine } from "@/features/copilot/ask-ai-model";
import { useVoiceMode } from "@/features/voice/use-voice-mode";
import { VoiceOverlay } from "@/features/voice/voice-overlay";
import { useColors, useScheme } from "@/theme";
import { radius, space } from "@/theme/tokens";

const IOS = Platform.OS === "ios";

/**
 * 07 Ask AI in the rich look: the web Copilot's chat (docs/AI_COPILOT.md), answered from the
 * member's own data and permissions, streamed as it is written. The green header holds History and
 * New chat; the chat sits on a rounded sheet over it. `?conversationId=&at=` reopens
 * a conversation from History; `?voice=1` starts in voice mode.
 */
export default function AskAiScreen() {
  const colors = useColors();
  const { company } = useActiveCompany();
  const status = useCopilotStatus(company.id);

  const header = <HeroHeader title="Ask AI" actions={<HeroButton symbol="clock" label="History" onPress={() => router.push("/copilot-history")} />} />;

  if (!status.data) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        {header}
        <View style={[styles.sheet, styles.padded, { backgroundColor: colors.groupedBackground }]}>
          {status.isError ? (
            <GroupedSection footer={status.error instanceof ApiError ? status.error.message : "Ask AI did not load."}>
              <ListRow title="Try Again" titleColor="tint" accessory="none" onPress={() => { void status.refetch(); }} />
            </GroupedSection>
          ) : <ActivityIndicator style={styles.loading} color={colors.secondaryLabel} accessibilityLabel="Loading Ask AI" />}
        </View>
      </View>
    );
  }
  if (!status.data.enabled) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.groupedBackground }]}>
        {header}
        <View style={[styles.sheet, styles.padded, { backgroundColor: colors.groupedBackground }]}>
          <GroupedSection footer={status.data.message ?? "An owner or administrator can turn on EstateOS AI on the web."}>
            <ListRow title="Ask AI is off" titleColor="secondaryLabel" />
          </GroupedSection>
        </View>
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
  const tabSpace = useTabBarSpace();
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
    <GlassTarget tab="ask-ai" style={styles.fill}>
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.groupedBackground }]} behavior={IOS ? "padding" : undefined}>
      <HeroHeader
        title="Ask AI"
        subtitle={subtitle}
        actions={(
          <>
            <HeroButton symbol="clock" label="History" onPress={() => router.push("/copilot-history")} />
            <HeroButton symbol="compose" label="New chat" onPress={() => { if (chat.busy) return; chat.reset(); setLoadedFor(wanted); setText(""); }} />
          </>
        )}
      />
      <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>
        <FlatList
          ref={list}
          data={chat.items}
          keyExtractor={item => item.key}
          renderItem={({ item, index }) => (
            <AskAiItem item={item} onRetry={index === chat.items.length - 1 && lastQuestion ? () => ask(lastQuestion) : undefined} />
          )}
          contentContainerStyle={styles.thread}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={requested && history.isPending && loadedFor !== wanted
            ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the conversation" />
            : undefined}
          ListEmptyComponent={<Welcome onAsk={ask} />}
        />
        {/* Above the floating tab bar (Android) until the keyboard opens and the bar slides away. */}
        <SafeAreaView edges={keyboard || tabSpace ? [] : ["bottom"]} style={[styles.pinned, !keyboard && tabSpace ? { paddingBottom: 10 + tabSpace } : null]}>
          {chat.busy || !chat.items.length ? null : (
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
      </View>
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
    </GlassTarget>
  );
}

/** An empty chat: a mint welcome card, then the starter questions as cards to tap. */
function Welcome({ onAsk }: { onAsk: (question: string) => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  return (
    <View style={styles.welcome}>
      <LinearGradient colors={[colors.softStart, colors.softEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.welcomeCard}>
        <View style={[styles.welcomeBadge, { backgroundColor: colors.tint }]}><Glyph name="sparkles" size={22} color={colors.onTint} /></View>
        <Text variant="title2" weight="700">How can I help today?</Text>
        <Text variant="subhead" color="secondaryLabel">
          Ask about leads, follow-ups, listings, projects and matches. Answers come from what you can see in EstateOS; nothing is changed.
        </Text>
      </LinearGradient>
      <Text variant="sectionHeader" color="secondaryLabel" accessibilityRole="header" style={styles.tryTitle}>TRY ASKING</Text>
      {COPILOT_STARTERS.map(starter => (
        <PressScale
          key={starter}
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={starter}
          onPress={() => onAsk(starter)}
          style={[styles.starter, { backgroundColor: colors.surface }, dark ? null : styles.shadow]}
        >
          <Text variant="body" weight="500" style={styles.starterText}>{starter}</Text>
          <View style={[styles.starterArrow, { backgroundColor: colors.circleFill }]}><Glyph name="arrowRight" size={13} color={colors.tint} weight="bold" /></View>
        </PressScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, marginTop: -24, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: "hidden" },
  padded: { padding: space.screen, paddingTop: 24, gap: space.groupGap },
  loading: { marginTop: 48 },
  thread: { paddingHorizontal: space.screen, paddingTop: 20, paddingBottom: 16, gap: 12 },
  pinned: { paddingHorizontal: space.screen, paddingTop: 8, paddingBottom: 10, gap: 8 },
  chips: { gap: 8 },
  welcome: { gap: 10 },
  welcomeCard: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 20, gap: 8 },
  welcomeBadge: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  tryTitle: { marginTop: 12, marginHorizontal: 4 },
  starter: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.photoCard, borderCurve: "continuous", paddingVertical: 14, paddingLeft: 16, paddingRight: 12 },
  starterText: { flex: 1, minWidth: 0 },
  starterArrow: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
});
