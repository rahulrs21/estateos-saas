import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

import { inboxRowLabel, type InboxRowView } from "./inbox-model";

/**
 * A conversation in the rich look: its own soft card with a mint avatar (a green dot when unread),
 * the name and time, a two-line preview, the channel as a tinted pill, and the unread count.
 */
export const ConversationCard = memo(function ConversationCard({ row, onPress, onLongPress }: {
  row: InboxRowView; onPress: (id: string) => void;
  /** A long press: Quick Look (a preview and what can be done). */
  onLongPress?: (row: InboxRowView) => void;
}) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const channelColor = colors[row.channel.color];
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={inboxRowLabel(row)}
      onPress={() => onPress(row.id)}
      onLongPress={onLongPress ? () => onLongPress(row) : undefined}
      style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <View>
        <Monogram initials={row.initials} size={48} tone="soft" />
        {row.unread ? <View style={[styles.dot, { backgroundColor: colors.tint, borderColor: colors.surface }]} /> : null}
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <Text variant="headline" weight={row.unread ? "700" : "600"} numberOfLines={1} style={styles.shrink}>{row.title}</Text>
          <Text variant="footnote" color={row.unread ? "tint" : "secondaryLabel"} weight={row.unread ? "600" : "400"}>{row.time}</Text>
        </View>
        {row.preview ? (
          <Text variant="subhead" color={row.unread ? "label" : "secondaryLabel"} numberOfLines={2} style={styles.preview}>{row.preview}</Text>
        ) : null}
        <View style={styles.bottom}>
          <View style={[styles.channel, { backgroundColor: `${channelColor}${dark ? "33" : "1A"}` }]}>
            <Text variant="caption" weight="600" style={{ color: channelColor }}>{row.channel.label}</Text>
          </View>
          {row.detail ? <Text variant="footnote" color="secondaryLabel" numberOfLines={1} style={styles.shrink}>{row.detail}</Text> : <View style={styles.shrink} />}
          {row.unreadCount > 0 ? (
            <View style={[styles.count, { backgroundColor: colors.tint }]}>
              <Text variant="caption" weight="700" style={{ color: colors.onTint }}>{row.unreadCount > 99 ? "99+" : row.unreadCount}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressScale>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, borderRadius: radius.photoCard, borderCurve: "continuous", padding: 14 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  dot: { position: "absolute", top: 0, right: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  top: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  shrink: { flex: 1, minWidth: 0 },
  preview: { lineHeight: 20 },
  bottom: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  channel: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  count: { minWidth: 22, minHeight: 22, paddingVertical: 2, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
});
