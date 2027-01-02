import { useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";

import { Glyph, type SymbolName } from "./glyph";
import { HeroButton } from "./hero-header";
import { HeroSurface } from "./hero-surface";
import { PressScale } from "./press-scale";
import { Text } from "./text";
import { Toggle } from "./toggle";
import { finishNow } from "@/lib/action-done";
import { useLightStatusBar } from "@/lib/status-bar";
import { MAX_TEXT_SCALE, useLargeText } from "@/lib/text-scale";
import { cardEdge, useColors, useGlass, useScheme } from "@/theme";
import { controlRim, PRESSED_OPACITY, radius, inputText } from "@/theme/tokens";

/**
 * Rich-look building blocks for forms and settings (New Lead, Book Viewing, Account).
 */

/**
 * The top of a sheet in the rich look: the green gradient with close, the title and a line.
 * `topInset` is the status bar height when it is shown full screen (a modal) rather than as a sheet.
 */
export function SheetHero({ title, subtitle, onClose, topInset = 0 }: { title: string; subtitle: string; onClose: () => void; topInset?: number }) {
  const colors = useColors();
  useLightStatusBar();
  return (
    <HeroSurface style={[styles.hero, topInset ? { paddingTop: styles.hero.paddingTop + topInset } : null]}>
      <View style={styles.heroText}>
        <Text variant="title1" weight="700" accessibilityRole="header" style={{ color: colors.onHero }}>{title}</Text>
        <Text variant="subhead" numberOfLines={2} style={{ color: colors.onHeroMuted }}>{subtitle}</Text>
      </View>
      {/* While the button says its action worked, closing does at once what was about to happen. */}
      <HeroButton symbol="close" label="Cancel" onPress={() => { if (!finishNow()) onClose(); }} />
    </HeroSurface>
  );
}

/** A white form card with a mint icon circle and a title. */
export function FormCard({ symbol, title, footer, children }: { symbol: SymbolName; title: string; footer?: string; children: ReactNode }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}>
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

/**
 * A labelled grey box to type in; red outline when the server's rules refuse it, with `error` (the
 * rule in words) under it. `leading` sits before the text ("+971 ⌄").
 */
export function FieldBox({ label, invalid = false, error, leading, password = false, wraps = false, ref, ...props }: InputProps & {
  label: string; invalid?: boolean; error?: string | null; leading?: ReactNode;
  /** A password: hidden, with a button to show it. */
  password?: boolean;
  /** One line of text that can be long (a title): it wraps so all of it shows, and takes no line breaks. */
  wraps?: boolean;
  /** To move the cursor here from the field before ("Next" on the keyboard). */
  ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const colors = useColors();
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  const glass = useGlass();
  // Liquid Glass's Input: a button that empties the field while it is being filled in.
  const clearable = glass && focused && Boolean(props.value) && !password && !props.multiline && !wraps && props.editable !== false;
  return (
    <View style={styles.field}>
      <Text variant="footnote" weight="600" color="secondaryLabel" importantForAccessibility="no" accessibilityElementsHidden>{label}</Text>
      <View style={[styles.box, props.multiline ? styles.multiBox : null, { backgroundColor: colors.inset, borderColor: invalid || error ? colors.destructive : "transparent" }]}>
        {leading}
        <TextInput
          maxFontSizeMultiplier={MAX_TEXT_SCALE}
          {...props}
          {...(wraps ? { multiline: true, submitBehavior: "blurAndSubmit" as const, onChangeText: (text: string) => props.onChangeText?.(text.replace(/\s*[\r\n]+\s*/g, " ")) } : null)}
          ref={ref}
          onFocus={event => { setFocused(true); props.onFocus?.(event); }}
          onBlur={event => { setFocused(false); props.onBlur?.(event); }}
          secureTextEntry={password ? !shown : props.secureTextEntry}
          accessibilityLabel={props.accessibilityLabel ?? label}
          placeholderTextColor={colors.placeholder}
          textAlignVertical={props.multiline ? "top" : props.textAlignVertical}
          accessibilityHint={error ?? props.accessibilityHint}
          style={[inputText, styles.input, props.multiline ? styles.multiInput : null, { color: colors.label }]}
        />
        {clearable ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} hitSlop={10} onPress={() => props.onChangeText?.("")}>
            <Glyph name="clear" size={18} color={colors.placeholder} />
          </Pressable>
        ) : null}
        {password ? (
          <Pressable accessibilityRole="button" accessibilityLabel={shown ? "Hide password" : "Show password"} hitSlop={10} onPress={() => setShown(value => !value)}>
            <Glyph name={shown ? "eyeSlash" : "eye"} size={18} color={colors.secondaryLabel} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text variant="footnote" color="destructive">{error}</Text> : null}
    </View>
  );
}

/**
 * One choice in a pick-one list (who to assign, which lead): a soft row with what leads it, a title
 * and line, and a round check; selected rows take the tint. Read out as a radio button.
 */
export function SelectRow({ title, subtitle, leading, selected, many = false, disabled = false, onPress, accessibilityLabel }: {
  /** More than one can be chosen: read out as a checkbox. */
  many?: boolean;
  title: string; subtitle?: string | null; leading?: ReactNode; selected: boolean; disabled?: boolean; onPress: () => void; accessibilityLabel?: string;
}) {
  const colors = useColors();
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole={many ? "checkbox" : "radio"}
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.select, { backgroundColor: selected ? colors.circleFill : colors.inset, borderColor: selected ? colors.tint : "transparent" }, disabled && !selected ? styles.disabled : null]}
    >
      {leading}
      <View style={styles.grow}>
        <Text variant="subhead" weight="600" numberOfLines={1}>{title}</Text>
        {subtitle ? <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      <View style={[styles.check, selected ? { backgroundColor: colors.tint, borderColor: colors.tint } : { borderColor: colors.separator }]}>
        {selected ? <Glyph name="checkmark" size={12} color={colors.onTint} weight="bold" /> : null}
      </View>
    </PressScale>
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
        style={[styles.box, styles.choice, { backgroundColor: colors.inset }]}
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
  const glass = useGlass();
  return (
    <View style={[styles.pills, { backgroundColor: colors.inset }]} accessibilityRole="tablist" accessibilityLabel={label}>
      {glass ? <ChoiceLens count={options.length} index={options.findIndex(option => option.value === value)} /> : null}
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.pill, selected && !glass ? { backgroundColor: colors.tint } : null]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} variant="subhead" weight="600" style={{ color: selected ? colors.onTint : colors.label }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Liquid Glass: the choice travels as one drop of tinted glass. It springs to the new option with
 * Liquid Glass UI's slide spring and stretches on the way; with Reduce Motion it is simply there.
 */
function ChoiceLens({ count, index }: { count: number; index: number }) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const slot = (width - PILLS_PADDING * 2 + PILLS_GAP) / count;
  const x = useSharedValue(0);
  const stretch = useSharedValue(1);
  const placed = useRef(false);
  useEffect(() => {
    if (!width || index < 0) return;
    // The first time, it starts on the choice; only a change makes it travel.
    if (reduceMotion || !placed.current) {
      placed.current = true;
      x.set(index * slot);
      return;
    }
    x.set(withSpring(index * slot, SLIDE_SPRING));
    stretch.set(withSequence(withTiming(1.14, { duration: 120 }), withSpring(1, SLIDE_SPRING)));
  }, [index, slot, width, reduceMotion, x, stretch]);
  const travel = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { scaleX: stretch.get() }] }));
  return (
    <View pointerEvents="none" style={styles.lensTrack} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width && index >= 0 ? <Animated.View style={[styles.lens, { width: slot - PILLS_GAP, backgroundColor: colors.tint }, controlRim, travel]} /> : null}
    </View>
  );
}

/** Liquid Glass UI's spring for a lens sliding to a new option (omega 14, zeta 0.75). */
const SLIDE_SPRING = { mass: 1, stiffness: 196, damping: 21 } as const;
const PILLS_PADDING = 4;
const PILLS_GAP = 4;

/** A switch row; the whole row toggles it, and screen readers hear one switch. */
export function SwitchRow({ title, symbol, value, onValueChange, disabled = false }: {
  title: string; symbol?: SymbolName; value: boolean; onValueChange: (value: boolean) => void; disabled?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.switchRow, disabled ? styles.disabled : null]}
    >
      {symbol ? <View style={[styles.rowIcon, { backgroundColor: colors.circleFill }]}><Glyph name={symbol} size={15} color={colors.tint} /></View> : null}
      <Text variant="body" style={styles.grow}>{title}</Text>
      <Toggle value={value} disabled={disabled} onValueChange={onValueChange} />
    </Pressable>
  );
}

/**
 * A row inside a card: an optional mint icon circle, the title, a value on the right, and a chevron
 * when it opens something. Without `onPress` it is plain text for screen readers.
 */
export function CardRow({ title, symbol, value, valueLines = 1, onPress, accessibilityHint, tone = "label" }: {
  title: string;
  symbol?: SymbolName;
  value?: string | null;
  /** 2 where the value can be long and must not be cut off (a call's purpose). */
  valueLines?: 1 | 2;
  onPress?: () => void;
  accessibilityHint?: string;
  /** "tint" for an action ("Turn On"); "destructive" for one that removes something ("Unlink"). */
  tone?: "label" | "tint" | "destructive";
}) {
  const colors = useColors();
  const large = useLargeText();
  const content = (
    <>
      {symbol ? <View style={[styles.rowIcon, { backgroundColor: colors.circleFill }]}><Glyph name={symbol} size={15} color={colors.tint} /></View> : null}
      {large ? (
        // Side by side, large text would cut both off; the value goes under the title.
        <View style={[styles.grow, styles.stacked]}>
          <Text variant="body" color={tone}>{title}</Text>
          {value ? <Text variant="body" color="secondaryLabel">{value}</Text> : null}
        </View>
      ) : (
        <>
          <Text variant="body" color={tone} numberOfLines={1} style={styles.grow}>{title}</Text>
          {value ? <Text variant="body" color="secondaryLabel" numberOfLines={valueLines} style={[styles.value, valueLines > 1 ? styles.longValue : null]}>{value}</Text> : null}
        </>
      )}
      {onPress ? <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" /> : null}
    </>
  );
  const label = [title, value].filter(Boolean).join(", ");
  if (!onPress) return <View style={styles.cardRow} accessible accessibilityLabel={label}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.cardRow, pressed ? styles.pressed : null]}
    >
      {content}
    </Pressable>
  );
}

/** A mint chip that opens a date or time choice ("16 Dec 2026", "10:00 AM"). */
export function ChipButton({ label, accessibilityLabel, onPress, disabled = false }: { label: string; accessibilityLabel: string; onPress: () => void; disabled?: boolean }) {
  const colors = useColors();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: colors.circleFill }, disabled ? styles.disabled : null]}
    >
      <Text variant="subhead" weight="600" color="tint">{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 44 },
  heroText: { flex: 1, minWidth: 0, gap: 4 },
  card: { borderRadius: radius.richCard, borderCurve: "continuous", padding: 16, gap: 14 },
  shadow: { shadowColor: "#0A2C25", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  cardTitle: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  field: { gap: 6 },
  box: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderCurve: "continuous", borderWidth: 1.5, borderColor: "transparent", paddingHorizontal: 14 },
  choice: { justifyContent: "space-between" },
  input: { flex: 1, minWidth: 0, paddingVertical: 12 },
  multiBox: { alignItems: "flex-start" },
  multiInput: { minHeight: 140 },
  shrink: { flexShrink: 1 },
  pills: { flexDirection: "row", borderRadius: 16, padding: PILLS_PADDING, gap: PILLS_GAP },
  lensTrack: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  lens: { position: "absolute", top: PILLS_PADDING, bottom: PILLS_PADDING, left: PILLS_PADDING, borderRadius: 12, borderCurve: "continuous" },
  pill: { flex: 1, minHeight: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  switchRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 },
  cardRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 },
  rowIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  grow: { flex: 1, minWidth: 0 },
  stacked: { paddingVertical: 6 },
  value: { flexShrink: 1, maxWidth: "55%", textAlign: "right" },
  longValue: { flexShrink: 0, maxWidth: "70%", textAlign: "right" },
  disabled: { opacity: 0.45 },
  pressed: { opacity: PRESSED_OPACITY },
  chip: { borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  select: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, minHeight: 56, borderRadius: 16, borderCurve: "continuous", borderWidth: 1.5 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
