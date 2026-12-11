import { spacing } from "@estateos/shared/tokens";
import { useNetworkState } from "expo-network";
import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "./button";
import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { useTheme } from "./theme";

/** A centred message for a screen or section with nothing to show. */
export function EmptyState({ icon, title, message, action }: { icon?: IconName; title: string; message?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.centred}>
      {icon ? <Icon name={icon} size={32} color={colors.mutedForeground} /> : null}
      <Text variant="title3" align="center" accessibilityRole="header">{title}</Text>
      {message ? <Text tone="muted" align="center">{message}</Text> : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

/** What went wrong, in plain words, with a retry. */
export function ErrorState({ message, onRetry, retrying = false }: { message: string; onRetry?: () => void; retrying?: boolean }) {
  return (
    <EmptyState
      icon="warning"
      title="Something went wrong"
      message={message}
      action={onRetry ? <Button title="Try again" variant="secondary" block={false} loading={retrying} onPress={onRetry} /> : undefined}
    />
  );
}

/** A full-screen spinner for the moments before a screen can show anything. */
export function FullScreenLoader({ label = "Loading" }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} accessible accessibilityLabel={label} accessibilityRole="progressbar">
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

/** A full screen with a message, for states that block the whole app (no company, update needed). */
export function BlockingScreen({ icon, title, message, children }: { icon: IconName; title: string; message: string; children?: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + spacing[6] }]}>
      <View style={styles.blockingBody}>
        <EmptyState icon={icon} title={title} message={message} />
      </View>
      {children ? <View style={styles.blockingActions}>{children}</View> : null}
    </View>
  );
}

/** A slim banner while the phone has no connection. Cached data stays on screen under it. */
export function OfflineBanner() {
  const { colors } = useTheme();
  const network = useNetworkState();
  // Unknown (undefined) is treated as online, so the banner never flashes at launch.
  if (network?.isConnected !== false && network?.isInternetReachable !== false) return null;
  return (
    <View style={[styles.banner, { backgroundColor: colors.muted }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icon name="offline" size={16} color={colors.mutedForeground} />
      <Text variant="footnote" tone="muted">You are offline. Showing what was last loaded.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centred: { alignItems: "center", justifyContent: "center", gap: spacing[2], paddingHorizontal: spacing[6], paddingVertical: spacing[8] },
  action: { marginTop: spacing[3] },
  fill: { flex: 1, alignItems: "stretch", justifyContent: "center" },
  blockingBody: { flex: 1, justifyContent: "center" },
  blockingActions: { gap: spacing[3], paddingHorizontal: spacing[6] },
  banner: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[4], paddingVertical: spacing[2], borderRadius: 10 },
});
