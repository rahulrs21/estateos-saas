import { DELIVERY_LABELS } from "@estateos/shared/inbox";
import { formatDubaiTime } from "@estateos/shared/leads";
import type { MobileMessage } from "@estateos/shared/mobile";
import { radius, spacing } from "@estateos/shared/tokens";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Icon } from "@/design/icon";
import { Text } from "@/design/text";
import { Gradient } from "@/design/gradient";
import { elevation, useTheme } from "@/design/theme";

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
  const theme = useTheme();
  const { colors, materials } = theme;
  const outbound = message.direction === "OUTBOUND";
  // The team's messages sit on the brand gradient, in its own text colour.
  const ink = outbound ? { color: materials.brandText } : undefined;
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
          elevation(theme, 1),
          outbound
            ? { borderBottomRightRadius: 6 }
            : { backgroundColor: colors.card, borderColor: materials.glassBorder, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 6 },
        ]}
      >
        {outbound ? <Gradient colors={failed ? [colors.destructive, colors.destructive] : materials.brand} style={[StyleSheet.absoluteFill, styles.fillRadius]} /> : null}
        {outbound && message.author ? <Text variant="caption" weight="700" style={[ink, styles.soft]}>{message.author}</Text> : null}
        {message.attachments.map(file => (
          <View key={file.id} style={[styles.file, { backgroundColor: outbound ? "rgba(255,255,255,0.18)" : colors.muted }]}>
            <Icon name="attachment" size={14} color={outbound ? materials.brandText : colors.mutedForeground} />
            <View style={styles.fileText}>
              <Text variant="footnote" weight="600" numberOfLines={1} style={ink}>{file.fileName}</Text>
              <Text variant="caption" tone={outbound ? "default" : "muted"} style={[ink, outbound ? styles.soft : null]}>
                {file.downloading ? "Receiving…" : file.available ? `${formatSize(file.sizeBytes)} · open on the web` : "Not available"}
              </Text>
            </View>
          </View>
        ))}
        {body ? <Text selectable style={[message.redacted ? styles.redacted : null, ink]} tone={message.redacted && !outbound ? "muted" : "default"}>{body}</Text> : null}
        {message.hasHtml ? <Text variant="caption" tone="muted" style={[ink, outbound ? styles.soft : null]}>Formatted email; the full version is on the web.</Text> : null}
        <View style={styles.meta}>
          <Text variant="caption" tone={outbound ? "default" : "muted"} style={[ink, outbound ? styles.soft : null]}>{[time, status].filter(Boolean).join(" · ")}</Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing[3], paddingVertical: 3, flexDirection: "row" },
  start: { justifyContent: "flex-start" },
  end: { justifyContent: "flex-end" },
  bubble: { maxWidth: "82%", borderRadius: 20, borderCurve: "continuous", paddingHorizontal: spacing[3] + 2, paddingVertical: spacing[2] + 1, gap: spacing[1], overflow: "hidden" },
  fillRadius: { borderRadius: 20 },
  soft: { opacity: 0.85 },
  file: { flexDirection: "row", alignItems: "center", gap: spacing[2], borderRadius: radius.md, padding: spacing[2] },
  fileText: { flexShrink: 1 },
  redacted: { fontStyle: "italic" },
  meta: { alignSelf: "flex-end" },
  system: { paddingHorizontal: spacing[6], paddingVertical: spacing[2] },
});
