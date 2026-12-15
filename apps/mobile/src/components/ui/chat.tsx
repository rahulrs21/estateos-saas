import type { ImageSource } from "expo-image";
import type { ComponentRef, Ref } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { useColors } from "@/theme";
import { PRESSED_OPACITY, hairline, radius, type } from "@/theme/tokens";

import { Glyph } from "./glyph";
import { Photo } from "./photo";
import { Text } from "./text";

export interface BubbleProps {
  direction: "incoming" | "outgoing";
  text: string;
  /** Under an outgoing bubble: "Delivered". */
  status?: string;
}

/** A chat bubble: incoming grey on the left, outgoing in the tint on the right; up to 75% wide, rounded 18. */
export function Bubble({ direction, text, status }: BubbleProps) {
  const colors = useColors();
  const outgoing = direction === "outgoing";
  return (
    <View style={[styles.bubbleWrap, outgoing ? styles.end : styles.start]}>
      <View style={[styles.bubble, { backgroundColor: outgoing ? colors.tint : colors.chatIncoming }]}>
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
        { backgroundColor: colors.groupedBackground, borderColor: colors.cardBorder },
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

/** A suggested reply in Chat: 40 tall, outlined, tint text. */
export function SuggestedReplyChip({ label, onPress, flex }: ChipProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.replyChip,
        { borderColor: colors.separator, backgroundColor: colors.surface },
        flex ? { flex } : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Text variant="subhead" weight="500" color="tint" numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** A suggested question in Ask AI: 34 tall, white, label text. */
export function SuggestionChip({ label, onPress }: ChipProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.suggestion, { backgroundColor: colors.surface }, pressed ? styles.pressed : null]}
    >
      <Text variant="subhead" numberOfLines={1}>{label}</Text>
    </Pressable>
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
  const canSend = (sendEnabled ?? value.trim().length > 0) && !sending;
  const input = (
    <TextInput
      ref={inputRef}
      value={value}
      onChangeText={onChangeText}
      maxLength={maxLength}
      editable={editable}
      placeholder={placeholder}
      placeholderTextColor={colors.placeholder}
      accessibilityLabel={accessibilityLabel}
      multiline
      style={[type.body, styles.input, { color: colors.label }]}
    />
  );
  const mic = onMic ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Dictate" onPress={onMic} hitSlop={4} style={styles.iconButton}>
      <Glyph name="mic" size={variant === "ai" ? 20 : 18} color={colors.secondaryLabel} />
    </Pressable>
  ) : null;

  if (variant === "ai") {
    return (
      <View style={[styles.aiBox, { backgroundColor: colors.surface, borderColor: colors.cardBorder }]}>
        {input}
        {mic}
        {sending && onStop ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Stop the answer" onPress={onStop} hitSlop={4} style={({ pressed }) => [styles.send, { backgroundColor: colors.tint }, pressed ? styles.pressed : null]}>
            <Glyph name="stop" size={14} color={colors.onTint} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={onSend}
            hitSlop={4}
            style={({ pressed }) => [styles.send, { backgroundColor: colors.tint }, pressed ? styles.pressed : null, canSend ? null : styles.dim]}
          >
            <Glyph name="arrowUp" size={18} color={colors.onTint} weight="bold" />
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={styles.chatRow}>
      {onAttach ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Attach" onPress={onAttach} hitSlop={4} style={({ pressed }) => [styles.attach, { backgroundColor: colors.chatIncoming }, pressed ? styles.pressed : null]}>
          <Glyph name="plus" size={18} color={colors.secondaryLabel} weight="semibold" />
        </Pressable>
      ) : null}
      <View style={[styles.chatField, { borderColor: colors.separator }]}>
        {input}
        {canSend ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={onSend} hitSlop={8} style={({ pressed }) => [styles.sendSmall, { backgroundColor: colors.tint }, pressed ? styles.pressed : null]}>
            <Glyph name="arrowUp" size={15} color={colors.onTint} weight="bold" />
          </Pressable>
        ) : mic}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubbleWrap: { maxWidth: "75%", gap: 2 },
  start: { alignSelf: "flex-start" },
  end: { alignSelf: "flex-end", alignItems: "flex-end" },
  bubble: { borderRadius: radius.bubble, borderCurve: "continuous", paddingVertical: 8, paddingHorizontal: 12 },
  status: { marginRight: 4 },
  card: { alignSelf: "flex-end", width: 230, borderRadius: radius.bubble, borderCurve: "continuous", overflow: "hidden", borderWidth: hairline },
  cardText: { paddingTop: 8, paddingHorizontal: 12, paddingBottom: 10 },
  repliesLabel: { flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 4 },
  replyChip: { height: 40, borderRadius: 20, borderWidth: hairline, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" },
  suggestion: { height: 34, borderRadius: 17, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  input: { flex: 1, minWidth: 0, paddingTop: 7, paddingBottom: 7, maxHeight: 120, lineHeight: undefined },
  iconButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  aiBox: { flexDirection: "row", alignItems: "flex-end", gap: 8, borderRadius: 22, borderWidth: hairline, paddingVertical: 4, paddingRight: 4, paddingLeft: 16 },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  chatRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  attach: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  chatField: { flex: 1, minHeight: 36, flexDirection: "row", alignItems: "flex-end", borderWidth: hairline, borderRadius: 18, paddingLeft: 12, paddingRight: 0 },
  sendSmall: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", margin: 4 },
  pressed: { opacity: PRESSED_OPACITY },
  dim: { opacity: 0.4 },
});
