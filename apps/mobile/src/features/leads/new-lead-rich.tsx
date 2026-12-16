import { LinearGradient } from "expo-linear-gradient";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Switch, TextInput, View } from "react-native";

import { Glyph, type SymbolName } from "@/components/ui/glyph";
import { HeroButton } from "@/components/ui/hero-header";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useColors, useScheme } from "@/theme";
import { radius, type } from "@/theme/tokens";

/** The top of the New Lead sheet in the rich look: the green gradient with close, the title and a line. */
export function SheetHero({ title, subtitle, onClose }: { title: string; subtitle: string; onClose: () => void }) {
  const colors = useColors();
  return (
    <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View style={styles.heroText}>
        <Text variant="title1" weight="700" accessibilityRole="header" style={{ color: colors.onHero }}>{title}</Text>
        <Text variant="subhead" numberOfLines={2} style={{ color: colors.onHeroMuted }}>{subtitle}</Text>
      </View>
      <HeroButton symbol="close" label="Cancel" onPress={onClose} />
    </LinearGradient>
  );
}

/** A white form card with a mint icon circle and a title. */
export function FormCard({ symbol, title, footer, children }: { symbol: SymbolName; title: string; footer?: string; children: ReactNode }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }, dark ? null : styles.shadow]}>
      <View style={styles.cardTitle}>
        <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name={symbol} size={16} color={colors.tint} /></View>
        <Text variant="headline" accessibilityRole="header">{title}</Text>
      </View>
      {children}
      {footer ? <Text variant="footnote" color="secondaryLabel">{footer}</Text> : null}
    </View>
  );
}

type InputProps = Omit<ComponentProps<typeof TextInput>, "style" | "placeholderTextColor">;

/** A labelled grey box to type in; red outline when the server's rules refuse it. `leading` sits before the text ("+971 ⌄"). */
export function FieldBox({ label, invalid = false, leading, ...props }: InputProps & { label: string; invalid?: boolean; leading?: ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text variant="footnote" weight="600" color="secondaryLabel" importantForAccessibility="no" accessibilityElementsHidden>{label}</Text>
      <View style={[styles.box, { backgroundColor: colors.groupedBackground, borderColor: invalid ? colors.destructive : "transparent" }]}>
        {leading}
        <TextInput
          {...props}
          accessibilityLabel={props.accessibilityLabel ?? label}
          placeholderTextColor={colors.placeholder}
          style={[type.body, styles.input, { color: colors.label }]}
        />
      </View>
    </View>
  );
}

/** A labelled grey box that opens a choice ("Budget   Any ⌄"). */
export function ChoiceBox({ label, value, onPress, accessibilityLabel }: { label: string; value: string; onPress: () => void; accessibilityLabel?: string }) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text variant="footnote" weight="600" color="secondaryLabel" importantForAccessibility="no" accessibilityElementsHidden>{label}</Text>
      <PressScale
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? `${label}, ${value}`}
        onPress={onPress}
        style={[styles.box, styles.choice, { backgroundColor: colors.groupedBackground }]}
      >
        <Text variant="body" numberOfLines={1} style={styles.shrink}>{value}</Text>
        <Glyph name="chevronDown" size={12} color={colors.tint} weight="bold" />
      </PressScale>
    </View>
  );
}

/** Two or more side-by-side choices (Buy / Rent): the chosen one filled in the tint. */
export function ChoicePills<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const colors = useColors();
  return (
    <View style={[styles.pills, { backgroundColor: colors.groupedBackground }]} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.pill, selected ? { backgroundColor: colors.tint } : null]}
          >
            <Text variant="subhead" weight="600" style={{ color: selected ? colors.onTint : colors.label }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A switch row; the whole row toggles it, and screen readers hear one switch. */
export function SwitchRow({ title, value, onValueChange }: { title: string; value: boolean; onValueChange: (value: boolean) => void }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      style={styles.switchRow}
    >
      <Text variant="body" style={styles.shrink}>{title}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: colors.switchOn, false: colors.switchOff }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={colors.switchOff}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

/** A mint chip that opens a date or time choice ("16 Dec 2026", "10:00 AM"). */
export function ChipButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={[styles.chip, { backgroundColor: colors.circleFill }]}>
      <Text variant="subhead" weight="600" color="tint">{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 44 },
  heroText: { flex: 1, minWidth: 0, gap: 4 },
  card: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 16, gap: 14 },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  cardTitle: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  field: { gap: 6 },
  box: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderCurve: "continuous", borderWidth: 1.5, paddingHorizontal: 14 },
  choice: { justifyContent: "space-between" },
  input: { flex: 1, minWidth: 0, paddingVertical: 12, lineHeight: undefined },
  shrink: { flexShrink: 1 },
  pills: { flexDirection: "row", borderRadius: 16, padding: 4, gap: 4 },
  pill: { flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  switchRow: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  chip: { borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
});
