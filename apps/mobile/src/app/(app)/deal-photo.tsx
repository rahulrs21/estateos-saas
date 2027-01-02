import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useDealPhoto } from "@/api/deals";
import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useActiveCompany } from "@/features/company/active-company";
import { clearPrivateFiles, openWithPhone } from "@/lib/private-files";

/** One photo of a deal's papers on black. It is downloaded once, and its copy goes when the screen closes. */
export default function DealPhotoScreen() {
  const { dealId = "", fileId = "", name = "photo.jpg", title = "Photo" } = useLocalSearchParams<{ dealId: string; fileId: string; name?: string; title?: string }>();
  const insets = useSafeAreaInsets();
  const { company } = useActiveCompany();
  const toast = useToast();
  const photo = useDealPhoto(company.id, dealId, fileId, name);
  useEffect(() => clearPrivateFiles, []);
  const uri = photo.data;
  const share = () => { if (uri) openWithPhone(uri, name, "image/*").catch(() => toast("The photo could not be opened in another app.", "error")); };
  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <Stack.Screen
        options={{
          title,
          headerRight: uri ? () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Open in another app" hitSlop={12} onPress={share}>
              <Glyph name="share" size={22} color="#ffffff" />
            </Pressable>
          ) : undefined,
        }}
      />
      {uri ? <Image source={{ uri }} cachePolicy="none" contentFit="contain" transition={0} accessibilityLabel={`${title}, ${name}`} style={styles.image} /> : photo.isError ? (
        <View style={styles.center}>
          <Glyph name="photo" size={32} color="rgba(255,255,255,0.6)" />
          <Text variant="subhead" style={styles.caption}>{photo.error instanceof ApiError ? photo.error.message : "The photo did not open."}</Text>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { void photo.refetch(); }}><Text variant="body" weight="600" style={styles.retry}>Try Again</Text></Pressable>
        </View>
      ) : photo.fetchStatus === "paused" ? (
        <View style={styles.center}><Text variant="subhead" style={styles.caption}>No internet. The photo opens when you are back online.</Text></View>
      ) : <ActivityIndicator color="#ffffff" accessibilityLabel="Loading the photo" />}
      {uri ? <Text variant="caption" style={styles.caption} numberOfLines={1}>{name}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000", justifyContent: "center" },
  image: { width: "100%", height: "85%" },
  center: { alignItems: "center", gap: 10, paddingHorizontal: 24 },
  caption: { color: "rgba(255,255,255,0.7)", padding: 12, textAlign: "center" },
  retry: { color: "#ffffff" },
});
