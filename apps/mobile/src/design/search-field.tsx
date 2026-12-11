import { spacing, typography } from "@estateos/shared/tokens";
import { Pressable, StyleSheet, TextInput } from "react-native";

import { GlassSurface } from "./glass";
import { Icon } from "./icon";
import { useTheme } from "./theme";

/** A glass search bar with a clear button. */
export function SearchField({ value, onChangeText, placeholder, label, maxLength = 120 }: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  /** What screen readers call the field, e.g. "Search leads". */
  label: string;
  maxLength?: number;
}) {
  const { colors } = useTheme();
  return (
    <GlassSurface radius={16} weight="strong" style={styles.search} raised={false}>
      <Icon name="search" size={18} color={colors.mutedForeground} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        selectionColor={colors.primary}
        accessibilityLabel={label}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        maxLength={maxLength}
        maxFontSizeMultiplier={1.4}
        style={[styles.input, { color: colors.foreground }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText("")}>
          <Icon name="clear" size={18} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingHorizontal: spacing[3] + 2, minHeight: 46, overflow: "hidden" },
  input: { ...typography.body, flex: 1, paddingVertical: spacing[2] },
});
