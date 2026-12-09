import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import { Children, Fragment, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { useTheme } from "./theme";

/** A titled, rounded group of rows (the grouped-list pattern of iOS Settings). */
export function ListSection({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children);
  return (
    <View style={styles.section}>
      {title ? <Text variant="footnote" weight="600" tone="muted" style={styles.heading} accessibilityRole="header">{title}</Text> : null}
      <View style={[styles.group, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? <View style={[styles.separator, { backgroundColor: colors.border }]} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? <Text variant="footnote" tone="muted" style={styles.heading}>{footer}</Text> : null}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Text or an element on the trailing side, e.g. a value or a badge. */
  detail?: ReactNode;
  icon?: IconName;
  leading?: ReactNode;
  onPress?: () => void;
  /** Shows a chevron; defaults to true when the row is pressable. */
  chevron?: boolean;
  tone?: "default" | "destructive";
  accessibilityHint?: string;
}

export function ListRow({ title, subtitle, detail, icon, leading, onPress, chevron = Boolean(onPress), tone = "default", accessibilityHint }: ListRowProps) {
  const { colors } = useTheme();
  const tint = tone === "destructive" ? colors.destructive : colors.foreground;
  const body = (
    <>
      {leading ?? (icon ? <Icon name={icon} color={tone === "destructive" ? colors.destructive : colors.mutedForeground} /> : null)}
      <View style={styles.text}>
        <Text style={{ color: tint }} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text variant="footnote" tone="muted" numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {typeof detail === "string" ? <Text tone="muted" numberOfLines={1} style={styles.detail}>{detail}</Text> : detail}
      {chevron ? <Icon name="chevronRight" size={14} color={colors.mutedForeground} /> : null}
    </>
  );
  if (!onPress) {
    return <View style={styles.row} accessible accessibilityLabel={[title, subtitle, typeof detail === "string" ? detail : null].filter(Boolean).join(", ")}>{body}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? { backgroundColor: colors.muted } : null]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing[2] },
  heading: { marginHorizontal: spacing[4] },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  separator: { height: StyleSheet.hairlineWidth, marginStart: spacing[4] },
  row: { minHeight: minTouchTarget + 6, flexDirection: "row", alignItems: "center", gap: spacing[3], paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  text: { flex: 1, gap: 2 },
  detail: { flexShrink: 1, maxWidth: "55%" },
});
