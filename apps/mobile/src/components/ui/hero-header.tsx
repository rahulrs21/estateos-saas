import { useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { setStatusBarStyle } from "expo-status-bar";
import { createContext, useCallback, useContext, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MAX_TEXT_SCALE } from "@/lib/text-scale";
import { useColors, useGlass, useScheme } from "@/theme";
import { controlRim, inputText, size } from "@/theme/tokens";

import { AppleGlass, useAppleGlass } from "./apple-glass";
import { Glyph, type SymbolName } from "./glyph";
import { PressScale } from "./press-scale";
import { Text } from "./text";

/**
 * The rich look's screen header: the deep green gradient under the status bar, a large title, a
 * line under it, round buttons on the right, and anything below (a search pill). The status bar
 * turns light while the screen is focused.
 */
export function HeroHeader({ title, titleLines = 1, subtitle, actions, onBack, children }: {
  title: string;
  /** 2 where the title is a name someone typed (a meeting, a customer), so it is not cut off. */
  titleLines?: 1 | 2;
  subtitle?: string; actions?: ReactNode; children?: ReactNode;
  /** A round back button above the title, for screens pushed over the tabs (Agenda). */
  onBack?: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  return (
    <LinearGradient colors={[colors.heroStart, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 8 }]}>
      {onBack ? <View style={styles.backRow}><HeroButton symbol="back" label="Back" onPress={onBack} /></View> : null}
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          <Text variant="largeTitle" accessibilityRole="header" style={{ color: colors.onHero }} numberOfLines={titleLines}>{title}</Text>
          {subtitle ? <Text variant="subhead" style={{ color: colors.onHeroMuted }} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
        {actions ? <HeroActions>{actions}</HeroActions> : null}
      </View>
      {children}
    </LinearGradient>
  );
}

/** Light status bar text over a green hero while the screen is focused; the usual style after. */
export function useLightStatusBar() {
  const scheme = useScheme();
  useFocusEffect(useCallback(() => {
    setStatusBarStyle("light");
    return () => setStatusBarStyle(scheme === "dark" ? "light" : "dark");
  }, [scheme]));
}

const Grouped = createContext(false);

/** Round buttons beside each other on the hero. In Liquid Glass they share one body of glass (its Button Group). */
export function HeroActions({ children }: { children: ReactNode }) {
  const glass = useGlass();
  const apple = useAppleGlass();
  return (
    <Grouped.Provider value={glass}>
      <View style={glass ? [styles.group, apple ? null : [styles.drawn, controlRim]] : styles.actions}>
        <AppleGlass radius={size.touch / 2} scheme="dark" />
        {children}
      </View>
    </Grouped.Provider>
  );
}

/** A round glassy button on the hero ("+", filter); `active` fills it white. */
export function HeroButton({ symbol, label, onPress, active = false }: { symbol: SymbolName; label: string; onPress: () => void; active?: boolean }) {
  const colors = useColors();
  const glass = useGlass();
  const apple = useAppleGlass();
  const grouped = useContext(Grouped);
  const face = active ? "#FFFFFF" : grouped || apple ? "transparent" : glass ? "rgba(255,255,255,0.20)" : "rgba(255,255,255,0.16)";
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      swellTo={1.1}
      // Neighbours in a group touch, so a press never reaches past its own button.
      hitSlop={grouped ? { top: 8, bottom: 8 } : 8}
      style={[styles.button, { backgroundColor: face }, glass && !grouped && !apple ? controlRim : null]}
    >
      {grouped || active ? null : <AppleGlass radius={size.touch / 2} scheme="dark" />}
      <Glyph name={symbol} size={19} color={active ? colors.heroEnd : "#FFFFFF"} weight="semibold" />
    </PressScale>
  );
}

/** The white search pill on the hero. */
export function HeroSearch({ value, onChangeText, placeholder, accessibilityLabel, onFocus, onBlur, onSubmitEditing, autoFocus, maxLength }: {
  value: string; onChangeText: (text: string) => void; placeholder: string; accessibilityLabel: string;
  /** For recent searches: shown while the field is focused and empty. */
  onFocus?: () => void; onBlur?: () => void;
  /** The search key: the term is worth remembering. */
  onSubmitEditing?: () => void;
  /** Opens the keyboard with the screen (Search). */
  autoFocus?: boolean; maxLength?: number;
}) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const glass = useGlass();
  const ink = dark ? "#FFFFFF" : "#000000";
  return (
    <View style={[styles.search, { backgroundColor: dark ? "rgba(255,255,255,0.14)" : glass ? "rgba(255,255,255,0.82)" : "#FFFFFF" }, glass ? controlRim : null]}>
      <Glyph name="search" size={17} color={dark ? colors.onHeroMuted : colors.secondaryLabel} weight="medium" />
      <TextInput
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={dark ? colors.onHeroMuted : colors.secondaryLabel}
        accessibilityLabel={accessibilityLabel}
        returnKeyType="search"
        autoCorrect={false}
        onFocus={onFocus}
        onBlur={onBlur}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
        maxLength={maxLength}
        style={[inputText, styles.input, { color: ink }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText("")}>
          <Glyph name="clear" size={17} color={dark ? colors.onHeroMuted : colors.placeholder} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 16, paddingBottom: 40, gap: 14 },
  backRow: { flexDirection: "row", marginBottom: -4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4 },
  titleText: { flex: 1, minWidth: 0 },
  actions: { flexDirection: "row", gap: 10 },
  group: { flexDirection: "row", borderRadius: size.touch / 2 },
  drawn: { backgroundColor: "rgba(255,255,255,0.20)" },
  button: { width: size.touch, height: size.touch, borderRadius: size.touch / 2, alignItems: "center", justifyContent: "center" },
  search: { minHeight: 46, borderRadius: 23, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 4 },
  input: { flex: 1, minWidth: 0, paddingVertical: 0 },
});
