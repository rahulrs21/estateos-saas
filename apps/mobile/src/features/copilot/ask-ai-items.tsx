import { cardRoute, type CopilotCard } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { memo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import type { CopilotItem } from "@/api/copilot";
import { Monogram } from "@/components/ui/avatar";
import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { Photo } from "@/components/ui/photo";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { useColors } from "@/theme";
import { radius } from "@/theme/tokens";

import { MarkdownView } from "./markdown-view";

/** One turn of Ask AI: the member's question in a tint bubble, or the answer card. */
export const AskAiItem = memo(function AskAiItem({ item, onRetry }: { item: CopilotItem; onRetry?: () => void }) {
  if (item.role === "user") {
    return <QuestionBubble text={item.text} />;
  }
  return <AnswerCard item={item} onRetry={onRetry} />;
});

export function QuestionBubble({ text }: { text: string }) {
  const colors = useColors();
  return (
    <View style={[styles.question, { backgroundColor: colors.tint }]}>
      <Text variant="body" selectable style={{ color: colors.onTint }}>{text}</Text>
    </View>
  );
}

/** The answer: "✦ EstateOS AI", the text, its records, and what went wrong if anything did. */
export function AnswerCard({ item, onRetry }: { item: CopilotItem; onRetry?: () => void }) {
  const colors = useColors();
  const streaming = item.status === "streaming";
  return (
    <View style={[styles.answer, { backgroundColor: colors.surface }]}>
      <View style={styles.label}>
        <Glyph name="sparkles" size={15} color={colors.tint} />
        <Text variant="footnote" weight="600" color="tint">EstateOS AI</Text>
      </View>
      {item.tools.length ? (
        <View style={styles.tools} accessibilityLiveRegion="polite">
          {item.tools.map(tool => (
            <View key={tool.id} style={[styles.tool, { backgroundColor: colors.fill }]}>
              {tool.state === "running"
                ? <ActivityIndicator size="small" color={colors.secondaryLabel} />
                : <Glyph name={tool.state === "done" ? "checkmark" : "warning"} size={11} color={tool.state === "done" ? colors.tint : colors.destructive} weight="semibold" />}
              <Text variant="caption" weight="600" color="secondaryLabel">{tool.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {item.text ? <MarkdownView source={item.text} /> : streaming ? (
        <View style={styles.thinking}><ActivityIndicator size="small" color={colors.secondaryLabel} /><Text variant="subhead" color="secondaryLabel">Thinking…</Text></View>
      ) : null}
      {item.cards.length ? <RecordCards cards={item.cards} /> : null}
      {item.status === "stopped" ? <Text variant="footnote" color="secondaryLabel">Stopped. This answer was not saved.</Text> : null}
      {item.status === "failed" ? (
        <View style={styles.failure} accessibilityRole="alert">
          <Text variant="footnote" color="destructive">{`${item.error?.message ?? "EstateOS AI could not answer."}${item.text ? " What is shown above was not saved." : ""}`}</Text>
          {item.error?.retryable && onRetry ? <TintedButton title="Try Again" size="inline" onPress={onRetry} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Records an answer names: a property row with its photo slot, or a lead with an avatar. Leads and properties open in the app. */
export function RecordCards({ cards }: { cards: CopilotCard[] }) {
  return <View style={styles.cards}>{cards.map(card => <RecordRow key={`${card.kind}:${card.id}`} card={card} />)}</View>;
}

function RecordRow({ card }: { card: CopilotCard }) {
  const colors = useColors();
  const route = cardRoute(card);
  const facts = [card.subtitle, card.fields.beds, card.fields.location].filter(Boolean).join(" · ");
  const title = card.kind === "lead" ? card.title : card.price ?? card.title;
  const detail = card.kind === "lead" ? facts : [card.price ? card.title : null, facts].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole={route ? "button" : undefined}
      accessibilityLabel={[title, detail, route ? null : "open on the web"].filter(Boolean).join(", ")}
      disabled={!route}
      onPress={() => { if (route) router.push(route); }}
      style={({ pressed }) => [styles.record, { backgroundColor: colors.groupedBackground }, pressed ? styles.pressed : null]}
    >
      {card.kind === "lead" ? <Monogram initials={leadRowInitials(card.title)} /> : <Photo width={56} height={56} radius={9} />}
      <View style={styles.recordText}>
        <Text variant="headline" numberOfLines={1}>{title}</Text>
        {detail ? <Text variant="footnote" color="secondaryLabel" numberOfLines={2}>{detail}</Text> : null}
        {route ? null : <Text variant="caption" color="secondaryLabel">On the web</Text>}
      </View>
      {route ? <Glyph name="chevronRight" size={13} color={colors.chevron} weight="semibold" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  question: { alignSelf: "flex-end", maxWidth: "78%", borderRadius: radius.bubble, borderCurve: "continuous", paddingVertical: 8, paddingHorizontal: 12, marginTop: 4 },
  answer: { borderRadius: radius.heroCard, borderCurve: "continuous", paddingVertical: 14, paddingHorizontal: 16, gap: 12 },
  label: { flexDirection: "row", alignItems: "center", gap: 6 },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  thinking: { flexDirection: "row", alignItems: "center", gap: 8 },
  cards: { gap: 8 },
  record: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: radius.group, borderCurve: "continuous" },
  recordText: { flex: 1, minWidth: 0 },
  failure: { gap: 8, alignItems: "flex-start" },
  pressed: { opacity: 0.7 },
});
