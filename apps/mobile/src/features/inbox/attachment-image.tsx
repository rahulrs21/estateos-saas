import { radius } from "@estateos/shared/tokens";
import { Image } from "expo-image";
import { StyleSheet, View, type StyleProp, type ImageStyle } from "react-native";

import { attachmentPath, useFileSource } from "@/api/inbox";
import { Skeleton } from "@/design/skeleton";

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
  const source = useFileSource(attachmentPath(conversationId, attachmentId, true));
  if (!source.data) return <View style={[styles.frame, style]}><Skeleton width="100%" height={200} rounded={radius.lg} /></View>;
  return (
    <Image
      source={source.data}
      cachePolicy="memory"
      contentFit={contentFit}
      transition={150}
      accessibilityLabel={label}
      style={[styles.frame, style]}
    />
  );
}

/** Photos the conversation can show inline; other files open in the phone's viewer. */
export const isPhoto = (mimeType: string) => mimeType === "image/jpeg" || mimeType === "image/png" || mimeType === "image/webp" || mimeType === "image/gif";

const styles = StyleSheet.create({
  frame: { width: 220, height: 200, borderRadius: radius.lg, overflow: "hidden" },
});
