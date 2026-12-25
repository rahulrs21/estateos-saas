import type { ImageSource } from "expo-image";
import type { ComponentRef, Ref } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { MAX_TEXT_SCALE } from "@/lib/text-scale";
import { cardEdge, useColors, useScheme } from "@/theme";
import { PRESSED_OPACITY, hairline, radius, inputText } from "@/theme/tokens";

import { Glyph } from "./glyph";
import { Photo } from "./photo";
import { PressScale } from "./press-scale";
import { Text } from "./text";

export interface BubbleProps {
  direction: "incoming" | "outgoing";
  text: string;
  /** Under an outgoing bubble: "Delivered". */
  status?: string;
}

/** Bubble shapes in the rich look: rounded 20, with a small "tail" corner on the sender's side. */
export const bubbleShape = StyleSheet.create({
  base: { borderRadius: radius.richBubble, borderCurve: "continuous", paddingVertical: 9, paddingHorizontal: 14 },
  incoming: { borderBottomLeftRadius: 6 },
  outgoing: { borderBottomRightRadius: 6 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
});

/** The incoming bubble's fill and shadow: a white card in light mode (on the grey thread), a grey one in dark. */
export function useIncomingBubble() {
  const colors = useColors();
  const dark = useScheme() === "dark";
  return [{ backgroundColor: dark ? colors.chatIncoming : colors.surface }, cardEdge(colors, dark ? null : bubbleShape.shadow)];
}

/** A chat bubble: incoming white on the left, outgoing in the tint on the right; up to 75% wide. */
export function Bubble({ direction, text, status }: BubbleProps) {
  const colors = useColors();
  const incoming = useIncomingBubble();
  const outgoing = direction === "outgoing";
  return (
    <View style={[styles.bubbleWrap, outgoing ? styles.end : styles.start]}>
      <View style={[bubbleShape.base, outgoing ? [bubbleShape.outgoing, { backgroundColor: colors.tint }] : [bubbleShape.incoming, incoming]]}>
        <Text variant="body" style={{ color: outgoing ? colors.onTint : colors.label }}>{text}</Text>
      </View>
      {status ? <Text variant="caption2" color="secondaryLabel" style={styles.status}>{status}</Text> : null}
    </View>
  );
}

export interface PropertyCardBubbleProps {
  photo?: ImageSource | null;
  price: string;
  /** "Marisol Yas Gardens · 3 bd · 2,350 sq ft". */
  title: string;
  onPress?: () => void;
}

/** A property shared in a chat: a 230 pt card with the listing photo, price and facts. */
export function PropertyCardBubble({ photo, price, title, onPress }: PropertyCardBubbleProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${price}, ${title}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.inset, borderColor: colors.cardBorder },
        pressed ? styles.pressed : null,
      ]}
    >
      <Photo source={photo} width="100%" height={110} placeholder="Listing photo" />
      <View style={styles.cardText}>
        <Text variant="subhead" weight="600">{price}</Text>
        <Text variant="footnote" color="secondaryLabel">{title}</Text>
      </View>
    </Pressable>
  );
}

/** "✦ Suggested replies" above the chips. */
export function SuggestedRepliesLabel() {
  const colors = useColors();
  return (
    <View style={styles.repliesLabel}>
      <Glyph name="sparkles" size={13} color={colors.tint} />
      <Text variant="caption" weight="600" color="secondaryLabel">Suggested replies</Text>
    </View>
  );
}

export interface ChipProps {
  label: string;
  onPress: () => void;
  /** Share a row's width (Chat's two replies split it 1.4 : 1). */
  flex?: number;
}

/** A suggested reply in Chat: a 40 pt mint pill with a sparkle and tint text. */
export function SuggestedReplyChip({ label, onPress, flex }: ChipProps) {
  const colors = useColors();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.replyChip, { backgroundColor: colors.circleFill }, flex ? { flex } : null]}
    >
      <Glyph name="sparkles" size={14} color={colors.tint} />
      <Text variant="subhead" weight="600" color="tint" numberOfLines={1} style={styles.shrink}>{label}</Text>
    </PressScale>
  );
}

/** A suggested question in Ask AI: a 36 pt mint pill with tint text. */
export function SuggestionChip({ label, onPress }: ChipProps) {
  const colors = useColors();
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.suggestion, { backgroundColor: colors.circleFill }]}>
      <Text variant="subhead" weight="500" color="tint" numberOfLines={1}>{label}</Text>
    </PressScale>
  );
}

export interface ComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  /** "WhatsApp" in Chat; "Ask about leads, listings, tasks" in Ask AI. */
  placeholder: string;
  /** What the box is for, for screen readers ("WhatsApp message", "Ask EstateOS AI"). */
  accessibilityLabel: string;
  onSend: () => void;
  /** Dictation; the mic hides without it. */
  onMic?: () => void;
  /** Chat's "+" (attach a file); hidden without it. */
  onAttach?: () => void;
  /** chat: "+" circle and an outlined field with the mic inside. ai: one rounded box with mic and a tint send button. */
  variant?: "chat" | "ai";
  sending?: boolean;
  /** The text box, so a screen can focus it (the mic opens the keyboard for dictation). */
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  maxLength?: number;
  editable?: boolean;
  /** Overrides "send when there is text" (a picked file can go without a caption). */
  sendEnabled?: boolean;
  /** Ask AI: while an answer streams, the send button stops it. */
  onStop?: () => void;
}

/** The message box at the bottom of Chat and Ask AI. */
export function Composer({ value, onChangeText, placeholder, accessibilityLabel, onSend, onMic, onAttach, variant = "chat", sending = false, inputRef, maxLength, editable = true, sendEnabled, onStop }: ComposerProps) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const canSend = (sendEnabled ?? value.trim().length > 0) && !sending;
  const input = (
    <TextInput
      maxFontSizeMultiplier={MAX_TEXT_SCALE}
      ref={inputRef}
      value={value}
      onChangeText={onChangeText}
      maxLength={maxLength}
      editable={editable}
      placeholder={placeholder}
      placeholderTextColor={colors.placeholder}
      accessibilityLabel={accessibilityLabel}
      multiline
      style={[inputText, styles.input, { color: colors.label }]}
    />
  );
  const mic = onMic ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Dictate" onPress={onMic} hitSlop={4} style={styles.iconButton}>
      <Glyph name="mic" size={variant === "ai" ? 20 : 18} color={colors.secondaryLabel} />
    </Pressable>
  ) : null;

  if (variant === "ai") {
    // Ask AI in the rich look: one floating white pill with the mic and a round green send button.
    return (
      <View style={[styles.aiBox, { backgroundColor: colors.surface }, dark ? { borderWidth: hairline, borderColor: colors.cardBorder } : cardEdge(colors, bubbleShape.shadow)]}>
        {input}
        {mic}
        {sending && onStop ? (
          <PressScale accessibilityRole="button" accessibilityLabel="Stop the answer" onPress={onStop} hitSlop={4} style={[styles.round, { backgroundColor: colors.tint }]}>
            <Glyph name="stop" size={14} color={colors.onTint} />
          </PressScale>
        ) : (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={onSend}
            hitSlop={4}
            style={[styles.round, { backgroundColor: colors.tint }, canSend ? null : styles.dim]}
          >
            <Glyph name="arrowUp" size={18} color={colors.onTint} weight="bold" />
          </PressScale>
        )}
      </View>
    );
  }

  // Chat in the rich look: a round mint "+", a grey pill for the text, and one round green button
  // that is the mic until there is something to send.
  return (
    <View style={styles.chatRow}>
      {onAttach ? (
        <PressScale accessibilityRole="button" accessibilityLabel="Attach" onPress={onAttach} hitSlop={4} style={[styles.round, { backgroundColor: colors.circleFill }]}>
          <Glyph name="plus" size={19} color={colors.tint} weight="semibold" />
        </PressScale>
      ) : null}
      <View style={[styles.chatField, { backgroundColor: colors.inset }]}>{input}</View>
      {canSend ? (
        <PressScale accessibilityRole="button" accessibilityLabel="Send" onPress={onSend} hitSlop={4} style={[styles.round, { backgroundColor: colors.tint }]}>
          <Glyph name="arrowUp" size={18} color={colors.onTint} weight="bold" />
        </PressScale>
      ) : onMic ? (
        <PressScale accessibilityRole="button" accessibilityLabel="Dictate" onPress={onMic} hitSlop={4} style={[styles.round, { backgroundColor: colors.tint }, sending ? styles.dim : null]}>
          <Glyph name="mic" size={18} color={colors.onTint} />
        </PressScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bubbleWrap: { maxWidth: "75%", gap: 2 },
  start: { alignSelf: "flex-start" },
  end: { alignSelf: "flex-end", alignItems: "flex-end" },
  status: { marginRight: 4 },
  card: { alignSelf: "flex-end", width: 230, borderRadius: radius.bubble, borderCurve: "continuous", overflow: "hidden", borderWidth: hairline },
  cardText: { paddingTop: 8, paddingHorizontal: 12, paddingBottom: 10 },
  repliesLabel: { flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 4 },
  replyChip: { minHeight: 40, paddingVertical: 6, borderRadius: 20, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  shrink: { flexShrink: 1 },
  suggestion: { minHeight: 36, paddingVertical: 6, borderRadius: 18, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  input: { flex: 1, minWidth: 0, paddingTop: 7, paddingBottom: 7, maxHeight: 160 },
  iconButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  aiBox: { flexDirection: "row", alignItems: "flex-end", gap: 6, borderRadius: 26, borderCurve: "continuous", paddingVertical: 6, paddingRight: 6, paddingLeft: 18 },
  chatRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  chatField: { flex: 1, minHeight: 40, flexDirection: "row", alignItems: "center", borderRadius: 20, borderCurve: "continuous", paddingHorizontal: 14 },
  pressed: { opacity: PRESSED_OPACITY },
  dim: { opacity: 0.4 },
});
