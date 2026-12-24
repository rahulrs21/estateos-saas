import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useLargeText } from "@/lib/text-scale";
import { useColors } from "@/theme";
import { size, space, type ColorToken } from "@/theme/tokens";

import { Glyph } from "./glyph";
import { Text } from "./text";
import { Toggle } from "./toggle";

export interface ListRowProps {
  title: string;
  /** Small label above the title (Lead detail's contact rows: "mobile"). */
  overline?: string;
  subtitle?: string;
  subtitleColor?: ColorToken;
  /** 15 pt under names (Leads, Inbox), 13 pt under actions and settings (Today, Account). */
  subtitleVariant?: "subhead" | "footnote";
  /** Lines of subtitle before it truncates (Inbox previews use 2). */
  subtitleLines?: number;
  /** Tinted action rows ("Move to Negotiation"), destructive ones ("Mark as Lost"). */
  titleColor?: ColorToken;
  /** Row titles with emphasis (lead names) are semibold. */
  titleWeight?: "400" | "600";
  /** "Sign Out" is centred. */
  centered?: boolean;
  /** Grey text on the right ("Unassigned", "08:00–21:00"). */
  value?: string;
  /** An IconTile or Monogram before the text. */
  leading?: ReactNode;
  /** 10 for rows with an avatar, 11 otherwise (DESIGN_SPEC.md, "Shape and spacing"). */
  paddingVertical?: 10 | 11;
  /** Space after the leading item: 12, or 14 after Account's 29 pt tiles (separator inset 59). */
  leadingGap?: 12 | 14;
  /** Anything else on the right, before the accessory (a StageLabel). */
  trailing?: ReactNode;
  /** Something after the title on its line (the urgent flag). */
  titleAccessory?: ReactNode;
  /** chevron: opens a screen. popup: opens a menu (chevron.up.chevron.down). Defaults to a chevron when the row opens something. */
  accessory?: "chevron" | "popup" | "none";
  /** An inline switch instead of an accessory; the whole row toggles it. */
  toggle?: { value: boolean; onValueChange: (value: boolean) => void };
  onPress?: () => void;
  /** For screen readers when the visible text is not enough. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
}

/**
 * A row of an inset grouped list, at least 44 pt tall: 11/16 padding, 10/16 with an avatar. Pressed
 * rows highlight in rowPressed, as in iOS lists.
 */
export function ListRow({
  title, overline, subtitle, subtitleColor = "secondaryLabel", subtitleVariant = "subhead", subtitleLines = 1, titleColor = "label", titleWeight = "400",
  centered = false, value, leading, leadingGap = 12, paddingVertical = 11, trailing, titleAccessory, accessory, toggle, onPress, accessibilityLabel, accessibilityHint, disabled = false,
}: ListRowProps) {
  const colors = useColors();
  const stacked = useLargeText() && Boolean(value || trailing);
  const showAccessory = toggle ? "none" : (accessory ?? (onPress ? "chevron" : "none"));
  const label = accessibilityLabel ?? [overline, title, subtitle, value].filter(Boolean).join(", ");
  const press = toggle ? () => toggle.onValueChange(!toggle.value) : onPress;

  const content = (
    <>
      {leading ? <View style={{ marginRight: leadingGap - 12 }}>{leading}</View> : null}
      <View style={[styles.text, centered ? styles.centered : null]}>
        {overline ? <Text variant="footnote" color="secondaryLabel">{overline}</Text> : null}
        <View style={styles.titleLine}>
          <Text variant="body" color={titleColor} weight={titleWeight} numberOfLines={1} style={styles.shrink}>{title}</Text>
          {titleAccessory}
        </View>
        {subtitle ? (
          <Text variant={subtitleVariant} color={subtitleColor} numberOfLines={subtitleLines}>{subtitle}</Text>
        ) : null}
        {/* With large text the value goes under the title: side by side both would be cut off. */}
        {stacked && value ? <Text variant="body" color="secondaryLabel">{value}</Text> : null}
        {stacked && trailing ? <View style={styles.under}>{trailing}</View> : null}
      </View>
      {(!stacked && (value || trailing)) || toggle || showAccessory !== "none" ? (
        <View style={[styles.trailing, { gap: showAccessory === "popup" ? 6 : 8 }]}>
          {value && !stacked ? <Text variant="body" color="secondaryLabel" numberOfLines={1} style={styles.value}>{value}</Text> : null}
          {stacked ? null : trailing}
          {toggle ? (
            <Toggle value={toggle.value} onValueChange={toggle.onValueChange} />
          ) : null}
          {showAccessory === "chevron" ? <Glyph name="chevronRight" size={13} color={colors.chevron} weight="semibold" /> : null}
          {showAccessory === "popup" ? <Glyph name="chevronUpDown" size={12} color={colors.secondaryLabel} weight="semibold" /> : null}
        </View>
      ) : null}
    </>
  );

  const padding = { paddingVertical, paddingHorizontal: space.rowHorizontal };
  if (!press) {
    return <View style={[styles.row, padding]} accessible accessibilityLabel={label}>{content}</View>;
  }
  return (
    <Pressable
      onPress={press}
      disabled={disabled}
      accessibilityRole={toggle ? "switch" : "button"}
      accessibilityState={toggle ? { checked: toggle.value, disabled } : { disabled }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.row, padding, pressed ? { backgroundColor: colors.rowPressed } : null, disabled ? styles.disabled : null]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: size.rowMin, flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0 },
  centered: { alignItems: "center" },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  under: { alignSelf: "flex-start", paddingTop: 2 },
  shrink: { flexShrink: 1 },
  trailing: { flexDirection: "row", alignItems: "center", flexShrink: 1, maxWidth: "60%" },
  value: { flexShrink: 1, textAlign: "right" },
  disabled: { opacity: 0.4 },
});
