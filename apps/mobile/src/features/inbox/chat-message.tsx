import { formatDubaiTime } from "@estateos/shared/leads";
import type { MobileMessage } from "@estateos/shared/mobile";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { bubbleShape, useIncomingBubble } from "@/components/ui/chat";
import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";
import { PRESSED_OPACITY } from "@/theme/tokens";

import { AttachmentImage, isPhoto } from "./attachment-image";
import { formatSize, messageBody } from "./chat-model";

type Attachment = MobileMessage["attachments"][number];

/**
 * One message in the rich look: the customer's as a white card on the left, the team's in the tint
 * on the right, up to 75% wide, rounded 20 with a tail corner. Photos show inline; other files open
 * in the phone's viewer.
 */
export const ChatMessage = memo(function ChatMessage({ message, status, conversationId, onOpenFile, onOpenPhoto }: {
  message: MobileMessage;
  /** Under the bubble: "Delivered", "Read", "Not Delivered". */
  status: string | null;
  conversationId: string;
  onOpenFile: (file: Attachment) => void;
  onOpenPhoto: (file: Attachment) => void;
}) {
  const colors = useColors();
  const incoming = useIncomingBubble();
  const outgoing = message.direction === "OUTBOUND";
  const time = formatDubaiTime(message.createdAt);

  if (message.type === "SYSTEM") {
    return (
      <View style={[styles.system, { backgroundColor: colors.circleFill }]} accessible accessibilityLabel={`${message.text ?? "Update"}, ${time}`}>
        <Text variant="caption2" color="secondaryLabel" weight="400" style={styles.center}>{message.text ?? "Update"}</Text>
      </View>
    );
  }

  const body = messageBody(message);
  const ink = outgoing ? colors.onTint : colors.label;
  const fill = outgoing ? [bubbleShape.outgoing, { backgroundColor: colors.tint }] : [bubbleShape.incoming, incoming];
  const label = [outgoing ? `You${message.author ? ` (${message.author})` : ""}` : "Customer", body, ...message.attachments.map(file => `attachment ${file.fileName}`), time, status].filter(Boolean).join(", ");

  return (
    <View style={[styles.wrap, outgoing ? styles.end : styles.start]} accessible accessibilityLabel={label}>
      {message.attachments.map(file => (file.available && isPhoto(file.mimeType) ? (
        <Pressable key={file.id} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${file.fileName}, opens full screen`} onPress={() => onOpenPhoto(file)} style={({ pressed }) => (pressed ? styles.pressed : null)}>
          <AttachmentImage conversationId={conversationId} attachmentId={file.id} label={`Photo ${file.fileName}`} />
        </Pressable>
      ) : (
        <Pressable
          key={file.id}
          accessibilityRole="button"
          accessibilityLabel={`${file.fileName}, ${formatSize(file.sizeBytes)}`}
          accessibilityHint={file.available ? "Opens the file" : undefined}
          accessibilityState={{ disabled: !file.available }}
          disabled={!file.available}
          onPress={() => onOpenFile(file)}
          style={({ pressed }) => [bubbleShape.base, fill, styles.file, pressed ? styles.pressed : null]}
        >
          <Glyph name={file.mimeType.startsWith("video/") || file.mimeType.startsWith("audio/") ? "play" : "doc"} size={20} color={ink} />
          <View style={styles.fileText}>
            <Text variant="subhead" weight="600" numberOfLines={1} style={{ color: ink }}>{file.fileName}</Text>
            <Text variant="caption" style={{ color: ink, opacity: 0.8 }}>
              {file.downloading ? "Receiving…" : file.available ? `${formatSize(file.sizeBytes)} · tap to open` : file.mediaError ?? "Not available"}
            </Text>
          </View>
        </Pressable>
      )))}
      {body ? (
        <View style={[bubbleShape.base, fill]}>
          <Text variant="body" selectable style={[{ color: ink }, message.redacted ? styles.redacted : null]}>{body}</Text>
          {message.hasHtml ? <Text variant="caption" style={{ color: ink, opacity: 0.8 }}>Formatted email; the full version is on the web.</Text> : null}
        </View>
      ) : null}
      {status ? <Text variant="caption2" color={status === "Not Delivered" ? "destructive" : "secondaryLabel"} style={styles.status}>{status}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { maxWidth: "75%", gap: 2, marginTop: 4 },
  start: { alignSelf: "flex-start", alignItems: "flex-start" },
  end: { alignSelf: "flex-end", alignItems: "flex-end" },
  file: { flexDirection: "row", alignItems: "center", gap: 8, maxWidth: 260 },
  fileText: { flexShrink: 1 },
  redacted: { fontStyle: "italic" },
  status: { marginRight: 4 },
  system: { alignSelf: "center", maxWidth: "85%", marginVertical: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14, borderCurve: "continuous" },
  center: { textAlign: "center" },
  pressed: { opacity: PRESSED_OPACITY },
});
