import { radius, spacing } from "@estateos/shared/tokens";
import { StyleSheet, View } from "react-native";

import { Text } from "./text";
import { useTheme, type Theme } from "./theme";

export type BadgeTone = keyof Theme["tiles"] | "neutral";

/** A small tinted label, e.g. a role or a status. */
export function Badge({ label, tone = "neutral" }: { label: string; tone?: BadgeTone }) {
  const theme = useTheme();
  const { bg, fg } = tone === "neutral" ? { bg: theme.colors.muted, fg: theme.colors.mutedForeground } : theme.tiles[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text variant="caption" weight="600" style={{ color: fg }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.full, paddingHorizontal: spacing[2] + 2, paddingVertical: 3, alignSelf: "flex-start" },
});
