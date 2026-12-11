import { spacing } from "@estateos/shared/tokens";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Text } from "./text";

/** A screen's large title, with an optional line above (eyebrow), a line under it, and actions on the right. */
export function ScreenHeader({ title, eyebrow, subtitle, actions }: { title: string; eyebrow?: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        {eyebrow ? <Text variant="footnote" weight="600" tone="muted" numberOfLines={1}>{eyebrow}</Text> : null}
        <Text variant="largeTitle" accessibilityRole="header" numberOfLines={2}>{title}</Text>
        {subtitle ? <Text tone="muted" numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: spacing[3], paddingHorizontal: spacing[5] },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: "row", gap: spacing[2], paddingBottom: 4 },
});
