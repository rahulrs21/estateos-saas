import { minTouchTarget, radius, spacing } from "@estateos/shared/tokens";
import { Children, Fragment, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "./icon";
import { Text } from "./text";
import { elevation, shape, useTheme, type Theme } from "./theme";

/** A titled, rounded group of rows on a softly raised card (the grouped-list pattern of iOS Settings). */
export function ListSection({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const theme = useTheme();
  const { colors, materials } = theme;
  const rows = Children.toArray(children);
  return (
    <View style={styles.section}>
      {title ? <Text variant="footnote" weight="700" tone="muted" style={[styles.heading, styles.caps]} accessibilityRole="header">{title}</Text> : null}
      <View style={[styles.shadow, elevation(theme, 1)]}>
        <View style={[styles.group, { backgroundColor: colors.card, borderColor: materials.glassBorder }]}>
          {rows.map((row, index) => (
            <Fragment key={index}>
              {index > 0 ? <View style={[styles.separator, { backgroundColor: colors.border }]} /> : null}
              {row}
            </Fragment>
          ))}
        </View>
      </View>
      {footer ? <Text variant="footnote" tone="muted" style={styles.heading}>{footer}</Text> : null}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Text or an element on the trailing side, e.g. a value or a badge (read with the row). */
  detail?: ReactNode;
  /** An interactive control on the trailing side, such as a switch: kept separately reachable by screen readers. */
  control?: ReactNode;
  icon?: IconName;
  leading?: ReactNode;
  onPress?: () => void;
  /** Shows a chevron; defaults to true when the row is pressable. */
  chevron?: boolean;
  tone?: "default" | "destructive";
  /** The tint behind the icon. */
  iconTone?: keyof Theme["tiles"];
  accessibilityHint?: string;
}

export function ListRow({ title, subtitle, detail, control, icon, leading, onPress, chevron = Boolean(onPress), tone = "default", iconTone = "teal", accessibilityHint }: ListRowProps) {
  const { colors, tiles } = useTheme();
  const tint = tone === "destructive" ? tiles.rose : tiles[iconTone];
  const titleColor = tone === "destructive" ? colors.destructive : colors.foreground;
  const body = (
    <>
      {leading ?? (icon ? <View style={[styles.iconTile, { backgroundColor: tint.bg }]}><Icon name={icon} size={17} color={tint.fg} /></View> : null)}
      <View style={styles.text}>
        <Text style={{ color: titleColor }} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text variant="footnote" tone="muted" numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {typeof detail === "string" ? <Text tone="muted" numberOfLines={1} style={styles.detail}>{detail}</Text> : detail}
      {chevron ? <Icon name="chevronRight" size={14} color={colors.mutedForeground} /> : null}
    </>
  );
  const label = [title, subtitle, typeof detail === "string" ? detail : null].filter(Boolean).join(", ");
  if (control) {
    // Grouping the row would hide the control from screen readers: the text is one element, the control another.
    return (
      <View style={styles.row}>
        <View style={styles.controlText} accessible accessibilityLabel={label}>{body}</View>
        {control}
      </View>
    );
  }
  if (!onPress) {
    return <View style={styles.row} accessible accessibilityLabel={label}>{body}</View>;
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
  controlText: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing[3] },
  section: { gap: spacing[2] },
  heading: { marginHorizontal: spacing[4] },
  caps: { textTransform: "uppercase", letterSpacing: 0.6, fontSize: 12 },
  shadow: { borderRadius: shape.card, borderCurve: "continuous" },
  group: { borderRadius: shape.card, borderCurve: "continuous", borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  separator: { height: StyleSheet.hairlineWidth, marginStart: spacing[4] },
  iconTile: { width: 30, height: 30, borderRadius: radius.md, borderCurve: "continuous", alignItems: "center", justifyContent: "center" },
  row: { minHeight: minTouchTarget + 6, flexDirection: "row", alignItems: "center", gap: spacing[3], paddingHorizontal: spacing[4], paddingVertical: spacing[3] },
  text: { flex: 1, gap: 2 },
  detail: { flexShrink: 1, maxWidth: "55%" },
});
