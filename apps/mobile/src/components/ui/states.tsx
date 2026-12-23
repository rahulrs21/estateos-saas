import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TintedButton } from "./buttons";
import { Glyph, type SymbolName } from "./glyph";
import { Text } from "./text";
import { useColors } from "@/theme";
import { space } from "@/theme/tokens";

/** A centred message for a screen or section with nothing to show: a soft icon circle, a title and a line. */
export function EmptyState({ icon, title, message, action }: { icon?: SymbolName; title: string; message?: string; action?: ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.centred}>
      {icon ? <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name={icon} size={26} color={colors.tint} /></View> : null}
      <Text variant="title3" accessibilityRole="header" style={styles.center}>{title}</Text>
      {message ? <Text variant="subhead" color="secondaryLabel" style={styles.center}>{message}</Text> : null}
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
      action={onRetry ? <TintedButton title="Try Again" size="inline" loading={retrying} onPress={onRetry} /> : undefined}
    />
  );
}

/** A full-screen spinner for the moments before a screen can show anything. */
export function FullScreenLoader({ label = "Loading" }: { label?: string }) {
  const colors = useColors();
  return (
    <View style={[styles.fill, styles.middle, { backgroundColor: colors.groupedBackground }]} accessible accessibilityLabel={label} accessibilityRole="progressbar">
      <ActivityIndicator color={colors.tint} size="large" />
    </View>
  );
}

/** A full screen with a message, for states that block the whole app (no company, update needed); its actions sit at the bottom. */
export function BlockingScreen({ icon, title, message, children }: { icon: SymbolName; title: string; message: string; children?: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fill, { backgroundColor: colors.groupedBackground, paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.fill, styles.middle]}>
        <EmptyState icon={icon} title={title} message={message} />
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}


const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { alignItems: "stretch", justifyContent: "center" },
  centred: { alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 28, paddingVertical: 32 },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  center: { textAlign: "center" },
  action: { marginTop: 12 },
  actions: { gap: 10, paddingHorizontal: space.screen },
});
