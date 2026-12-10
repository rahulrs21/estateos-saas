import { DELIVERY_LABELS } from "@estateos/shared/inbox";
import { formatDubaiTime } from "@estateos/shared/leads";
import type { MobileMessage } from "@estateos/shared/mobile";
import { radius, spacing } from "@estateos/shared/tokens";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";

/** What to show for a message with no text, by its type. */
const TYPE_LABELS: Partial<Record<MobileMessage["type"], string>> = {
  IMAGE: "Photo", VIDEO: "Video", AUDIO: "Voice message", DOCUMENT: "Document", LOCATION: "Location", CONTACTS: "Contact card", TEMPLATE: "Template message", UNKNOWN: "Message",
};

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** One message: the customer's on the left, the team's on the right, with time and delivery. */
export const MessageBubble = memo(function MessageBubble({ message }: { message: MobileMessage }) {
  const { colors, tiles } = useTheme();
  const outbound = message.direction === "OUTBOUND";
  const time = formatDubaiTime(message.createdAt);

  if (message.type === "SYSTEM") {
    return (
      <View style={styles.system} accessible accessibilityLabel={`${message.text ?? "Update"}, ${time}`}>
        <Text variant="caption" tone="muted" align="center">{message.text ?? "Update"} · {time}</Text>
      </View>
    );
  }

  const body = message.redacted ? "Removed under the company's message retention rules." : message.text ?? (message.attachments.length ? null : TYPE_LABELS[message.type] ?? "Message");
  const status = outbound ? DELIVERY_LABELS[message.deliveryStatus] : null;
  const failed = message.deliveryStatus === "FAILED";
  const label = [outbound ? `You${message.author ? ` (${message.author})` : ""}` : "Customer", body, ...message.attachments.map(file => `attachment ${file.fileName}`), time, status].filter(Boolean).join(", ");

  return (
    <View style={[styles.row, outbound ? styles.end : styles.start]} accessible accessibilityLabel={label}>
      <View
        style={[
          styles.bubble,
          outbound
            ? { backgroundColor: tiles.teal.bg, borderBottomRightRadius: 4 }
            : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 4 },
        ]}
      >
        {outbound && message.author ? <Text variant="caption" weight="600" style={{ color: tiles.teal.fg }}>{message.author}</Text> : null}
        {message.attachments.map(file => (
          <View key={file.id} style={[styles.file, { backgroundColor: colors.muted }]}>
            <Icon name="attachment" size={14} color={colors.mutedForeground} />
            <View style={styles.fileText}>
              <Text variant="footnote" weight="600" numberOfLines={1}>{file.fileName}</Text>
              <Text variant="caption" tone="muted">
                {file.downloading ? "Receiving…" : file.available ? `${formatSize(file.sizeBytes)} · open on the web` : "Not available"}
              </Text>
            </View>
          </View>
        ))}
        {body ? <Text selectable style={message.redacted ? styles.redacted : null} tone={message.redacted ? "muted" : "default"}>{body}</Text> : null}
        {message.hasHtml ? <Text variant="caption" tone="muted">Formatted email; the full version is on the web.</Text> : null}
        <View style={styles.meta}>
          <Text variant="caption" tone={failed ? "destructive" : "muted"}>{[time, status].filter(Boolean).join(" · ")}</Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing[3], paddingVertical: 3, flexDirection: "row" },
  start: { justifyContent: "flex-start" },
  end: { justifyContent: "flex-end" },
  bubble: { maxWidth: "82%", borderRadius: radius.xl, paddingHorizontal: spacing[3], paddingVertical: spacing[2], gap: spacing[1] },
  file: { flexDirection: "row", alignItems: "center", gap: spacing[2], borderRadius: radius.md, padding: spacing[2] },
  fileText: { flexShrink: 1 },
  redacted: { fontStyle: "italic" },
  meta: { alignSelf: "flex-end" },
  system: { paddingHorizontal: spacing[6], paddingVertical: spacing[2] },
});
