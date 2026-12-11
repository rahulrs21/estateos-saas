import { spacing } from "@estateos/shared/tokens";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { attachmentPath, isConversationId } from "@/api/inbox";
import { useSession } from "@/auth/session";
import { Icon } from "@/design/icon";
import { EmptyState } from "@/design/states";
import { Text } from "@/design/text";
import { useToast } from "@/design/toast";
import { AttachmentImage } from "@/features/inbox/attachment-image";
import { openReceivedFile } from "@/lib/files";

/** A received photo, full screen on black, with "Open" to hand it to the phone's viewer (to save or share it). */
export default function AttachmentScreen() {
  const { conversationId = "", attachmentId = "", name = "Photo", mimeType = "image/jpeg" } = useLocalSearchParams<{ conversationId: string; attachmentId: string; name?: string; mimeType?: string }>();
  const insets = useSafeAreaInsets();
  const { api } = useSession();
  const toast = useToast();
  const [opening, setOpening] = useState(false);

  if (!isConversationId(conversationId) || !isConversationId(attachmentId)) return <EmptyState icon="photo" title="This photo is unavailable" />;

  async function open() {
    if (opening) return;
    setOpening(true);
    try {
      await openReceivedFile(await api.authorized(attachmentPath(conversationId, attachmentId)), attachmentId, name, mimeType);
    } catch (error) {
      toast(error instanceof ApiError ? error.message : "The photo could not be opened in another app.", "error");
    } finally {
      setOpening(false);
    }
  }

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <Stack.Screen
        options={{
          title: name,
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Open in another app" hitSlop={12} onPress={open} disabled={opening}>
              {opening ? <ActivityIndicator color="#ffffff" /> : <Icon name="share" size={22} color="#ffffff" />}
            </Pressable>
          ),
        }}
      />
      <AttachmentImage conversationId={conversationId} attachmentId={attachmentId} contentFit="contain" label={`Photo ${name}`} style={styles.image} />
      <Text variant="caption" align="center" style={styles.caption} numberOfLines={1}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000", justifyContent: "center" },
  image: { width: "100%", height: "85%", borderRadius: 0 },
  caption: { color: "rgba(255,255,255,0.7)", padding: spacing[3] },
});
