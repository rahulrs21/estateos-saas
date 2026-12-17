import { spacing, typography } from "@estateos/shared/tokens";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { ON_WHITE } from "./brand";
import { GlassSurface } from "./glass";
import { Icon } from "./icon";
import { useTheme } from "./theme";

/**
 * A search bar with a clear button: glass on the page, or (`tone="onBrand"`) a solid white bar on
 * a brand header band, as in the big shopping apps.
 */
export function SearchField({ value, onChangeText, placeholder, label, maxLength = 120, tone = "default" }: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  /** What screen readers call the field, e.g. "Search leads". */
  label: string;
  maxLength?: number;
  tone?: "default" | "onBrand";
}) {
  const { colors } = useTheme();
  const onBrand = tone === "onBrand";
  const text = onBrand ? ON_WHITE.text : colors.foreground;
  const muted = onBrand ? ON_WHITE.muted : colors.mutedForeground;
  const content = (
    <>
      <Icon name="search" size={18} color={onBrand ? ON_WHITE.brand : muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={muted}
        selectionColor={onBrand ? ON_WHITE.brand : colors.primary}
        accessibilityLabel={label}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        maxLength={maxLength}
        maxFontSizeMultiplier={1.4}
        style={[styles.input, { color: text }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText("")}>
          <Icon name="clear" size={18} color={muted} />
        </Pressable>
      ) : null}
    </>
  );
  if (onBrand) return <View style={[styles.search, styles.onBrand]}>{content}</View>;
  return <GlassSurface radius={16} weight="strong" style={styles.search} raised={false}>{content}</GlassSurface>;
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[3] + 2, minHeight: 46, overflow: "hidden" },
  onBrand: { minHeight: 50, borderRadius: 18, borderCurve: "continuous", backgroundColor: "#ffffff", shadowColor: "#000000", shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5, overflow: "visible" },
  input: { fontSize: typography.body.fontSize, flex: 1, paddingVertical: spacing[2] },
});
