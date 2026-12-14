import { cardRoute, type CopilotCard } from "@estateos/shared/mobile";
import { radius, spacing } from "@estateos/shared/tokens";
import { router } from "expo-router";
import { memo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";

import type { CopilotItem } from "@/api/copilot";
import { Button } from "@/design/button";
import { Gradient } from "@/design/gradient";
import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { elevation, shape, useTheme } from "@/design/theme";

import { MarkdownView } from "./markdown-view";

/** One turn of the chat: the member's question on the brand gradient, or the Copilot's answer with its progress and records. */
export const ChatItem = memo(function ChatItem({ item, onRetry }: { item: CopilotItem; onRetry?: () => void }) {
  const theme = useTheme();
  const { colors, materials } = theme;

  if (item.role === "user") {
    return (
      <View style={styles.userRow}>
        <Gradient colors={materials.brand} style={styles.userBubble}>
          <Text selectable style={{ color: materials.brandText }}>{item.text}</Text>
        </Gradient>
      </View>
    );
  }

  const streaming = item.status === "streaming";
  return (
    <View style={styles.answerRow}>
      <Gradient colors={materials.brand} style={styles.avatar}><Icon name="sparkles" size={15} color={materials.brandText} /></Gradient>
      <View style={[styles.answer, elevation(theme, 1), { backgroundColor: colors.card, borderColor: materials.glassBorder }]}>
        {item.tools.length ? (
          <View style={styles.tools} accessibilityLiveRegion="polite">
            {item.tools.map(tool => (
              <View key={tool.id} style={[styles.tool, { backgroundColor: colors.muted }]}>
                {tool.state === "running" ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name={tool.state === "done" ? "check" : "warning"} size={12} color={tool.state === "done" ? colors.primary : colors.destructive} />}
                <Text variant="caption" weight="600" tone="muted">{tool.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {item.text ? <MarkdownView source={item.text} /> : streaming ? (
          <View style={styles.thinking}><ActivityIndicator size="small" color={colors.primary} /><Text variant="footnote" tone="muted">Thinking…</Text></View>
        ) : null}
        {item.cards.length ? <CopilotCards cards={item.cards} /> : null}
        {item.status === "stopped" ? <Text variant="caption" tone="muted">Stopped. This answer was not saved.</Text> : null}
        {item.status === "failed" ? (
          <View style={styles.failure} accessibilityRole="alert">
            <Text variant="footnote" tone="destructive">{item.error?.message ?? "The Copilot could not answer."}{item.text ? " What is shown above was not saved." : ""}</Text>
            {item.error?.retryable && onRetry ? <Button title="Try again" variant="secondary" block={false} onPress={onRetry} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
});

/** Record cards from an answer, side by side; each opens its lead, project or listing where the app has one. */
export function CopilotCards({ cards }: { cards: CopilotCard[] }) {
  const { colors, tiles } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
      {cards.map(card => {
        const route = cardRoute(card);
        const tone = card.kind === "lead" ? tiles.teal : card.kind === "project" ? tiles.violet : tiles.blue;
        return (
          <Pressable
            key={`${card.kind}:${card.id}`}
            accessibilityRole={route ? "button" : undefined}
            accessibilityLabel={[card.title, card.subtitle, card.price, route ? null : "open on the web"].filter(Boolean).join(", ")}
            disabled={!route}
            onPress={() => { if (route) router.navigate(route); }}
            style={({ pressed }) => [styles.card, { backgroundColor: colors.background, borderColor: colors.border }, pressed ? styles.pressed : null]}
          >
            <View style={[styles.kind, { backgroundColor: tone.bg }]}>
              <Text variant="caption" weight="700" style={{ color: tone.fg }}>{card.kind === "lead" ? "Lead" : card.kind === "project" ? "Project" : card.kind === "listing" ? "Listing" : "Property"}</Text>
            </View>
            <Text weight="700" numberOfLines={2}>{card.title}</Text>
            {card.subtitle ? <Text variant="caption" tone="muted" numberOfLines={2}>{card.subtitle}</Text> : null}
            {card.price ? <Text variant="footnote" weight="700" tone="primary" numberOfLines={1}>{card.price}</Text> : null}
            {route ? null : <Text variant="caption" tone="muted">On the web</Text>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  userRow: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: spacing[4], paddingVertical: spacing[1] + 2 },
  userBubble: { maxWidth: "84%", borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: spacing[4], paddingVertical: spacing[3], overflow: "hidden" },
  answerRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing[2], paddingHorizontal: spacing[4], paddingVertical: spacing[1] + 2 },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", overflow: "hidden", marginTop: 2 },
  answer: { flex: 1, gap: spacing[3], padding: spacing[4], borderRadius: shape.card, borderCurve: "continuous", borderTopLeftRadius: 6, borderWidth: StyleSheet.hairlineWidth },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  tool: { flexDirection: "row", alignItems: "center", gap: spacing[1] + 2, borderRadius: 999, paddingHorizontal: spacing[2] + 2, paddingVertical: 4 },
  thinking: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  failure: { gap: spacing[2], alignItems: "flex-start" },
  cards: { gap: spacing[2] },
  card: { width: 190, gap: 4, padding: spacing[3], borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  kind: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: spacing[2], paddingVertical: 2, marginBottom: 2 },
  pressed: { opacity: 0.7 },
});
