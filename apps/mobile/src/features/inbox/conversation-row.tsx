import { CHANNEL_LABELS } from "@estateos/shared/inbox";
import type { MobileConversationSummary } from "@estateos/shared/mobile";
import { radius, spacing } from "@estateos/shared/tokens";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/design/avatar";
import { PressScale, Reveal } from "@/design/motion";
import { Icon, type IconName } from "@/design/icon";
import { Text } from "@/design/text";
import { elevation, shape, useTheme } from "@/design/theme";
import { compactTime } from "@/lib/dates";

export const CHANNEL_ICONS: Record<MobileConversationSummary["channel"], IconName> = { WHATSAPP: "message", EMAIL: "mail", WEBSITE: "globe", INTERNAL: "chat" };
/** Each channel's own colour on the avatar badge (WhatsApp green, email blue, website violet). */
const CHANNEL_COLORS: Record<MobileConversationSummary["channel"], string> = { WHATSAPP: "#16a34a", EMAIL: "#2563eb", WEBSITE: "#7c3aed", INTERNAL: "#64748b" };

/** One conversation: who, on which channel, the latest message, and whether it is unread. `order` staggers the first rows in. */
export const ConversationRow = memo(function ConversationRow({ conversation, onPress, now, order }: {
  conversation: MobileConversationSummary;
  onPress: (id: string) => void;
  now: Date;
  order?: number;
}) {
  const theme = useTheme();
  const { colors, materials } = theme;
  const unread = conversation.unreadCount > 0;
  const preview = conversation.preview ?? (conversation.subject ? conversation.subject : "No messages yet");
  const label = [
    conversation.title,
    CHANNEL_LABELS[conversation.channel],
    unread ? `${conversation.unreadCount} unread` : null,
    preview,
    conversation.assignee ? `assigned to ${conversation.assignee.name}` : "unassigned",
    conversation.optedOut ? "opted out" : null,
  ].filter(Boolean).join(", ");

  const row = (
    <View style={styles.cell}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens the conversation"
        testID="conversation-row"
        scaleTo={0.97}
        onPress={() => onPress(conversation.id)}
        style={[
          styles.row,
          elevation(theme, 1),
          { backgroundColor: colors.card, borderColor: unread ? colors.primary : materials.glassBorder },
          unread ? styles.unreadCard : null,
        ]}
      >
        <View>
          <Avatar name={conversation.title} size={46} />
          <View style={[styles.channel, { backgroundColor: CHANNEL_COLORS[conversation.channel], borderColor: colors.card }]}>
            <Icon name={CHANNEL_ICONS[conversation.channel]} size={11} color="#ffffff" />
          </View>
        </View>
        <View style={styles.body}>
          <View style={styles.line}>
            <Text variant="headline" weight={unread ? "700" : "600"} numberOfLines={1} style={styles.title}>{conversation.title}</Text>
            <Text variant="caption" tone={unread ? "primary" : "muted"} weight={unread ? "600" : "400"}>{compactTime(conversation.lastMessageAt, now)}</Text>
          </View>
          {conversation.subject && conversation.channel === "EMAIL" ? <Text variant="footnote" numberOfLines={1}>{conversation.subject}</Text> : null}
          <View style={styles.line}>
            <Text variant="footnote" tone={unread ? "default" : "muted"} numberOfLines={2} style={styles.title}>{preview}</Text>
            {unread ? (
              <View style={[styles.unread, { backgroundColor: colors.primary }]}>
                <Text variant="caption" weight="700" style={{ color: colors.primaryForeground }}>{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</Text>
              </View>
            ) : null}
          </View>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {[conversation.assignee?.name ?? "Unassigned", conversation.lead ? `Lead: ${conversation.lead.name}` : null, conversation.optedOut ? "Opted out" : null].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </PressScale>
    </View>
  );
  return order !== undefined && order < 8 ? <Reveal order={order}>{row}</Reveal> : row;
});

const styles = StyleSheet.create({
  cell: { paddingHorizontal: spacing[4], paddingVertical: 5 },
  row: { flexDirection: "row", gap: spacing[3], padding: spacing[3] + 2, borderRadius: shape.card, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth },
  unreadCard: { borderWidth: 1 },
  channel: { position: "absolute", end: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 3, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  title: { flex: 1 },
  unread: { minWidth: 20, height: 20, borderRadius: radius.full, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
});
