import { Image } from "expo-image";
import { StyleSheet, View, type ImageStyle, type StyleProp } from "react-native";

import { attachmentPath, useFileSource } from "@/api/inbox";
import { useColors } from "@/theme";
import { radius } from "@/theme/tokens";

/**
 * A received photo, fetched with the member's sign-in through the authorized attachment route.
 * Kept in memory only: customer files are never written to the phone's image cache.
 */
export function AttachmentImage({ conversationId, attachmentId, style, contentFit = "cover", label }: {
  conversationId: string;
  attachmentId: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: "cover" | "contain";
  label: string;
}) {
  const colors = useColors();
  const source = useFileSource(attachmentPath(conversationId, attachmentId, true));
  if (!source.data) return <View style={[styles.frame, { backgroundColor: colors.imagePlaceholder }, style]} accessibilityLabel={`${label}, loading`} />;
  return <Image source={source.data} cachePolicy="memory" contentFit={contentFit} transition={0} accessibilityLabel={label} style={[styles.frame, style]} />;
}

/** Photos the conversation can show inline; other files open in the phone's viewer. */
export const isPhoto = (mimeType: string) => mimeType === "image/jpeg" || mimeType === "image/png" || mimeType === "image/webp" || mimeType === "image/gif";

const styles = StyleSheet.create({
  frame: { width: 230, height: 180, borderRadius: radius.bubble, overflow: "hidden" },
});
