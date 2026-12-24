import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { MAX_TEXT_SCALE } from "@/lib/text-scale";
import { useColors } from "@/theme";
import { radius, size, inputText } from "@/theme/tokens";

import { Glyph } from "./glyph";

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  /** "Search", "Search ref, project or area". */
  placeholder?: string;
  /** What is searched, for screen readers ("Search leads"). */
  accessibilityLabel: string;
  onSubmit?: () => void;
}

/**
 * The search field from the design: 36 tall, rounded 10, on the fill colour, a magnifier and
 * "Search". Screens with a native header use its search bar on iOS instead (headerSearchBarOptions).
 */
export function SearchField({ value, onChangeText, placeholder = "Search", accessibilityLabel, onSubmit }: SearchFieldProps) {
  const colors = useColors();
  return (
    <View style={[styles.field, { backgroundColor: colors.fill }]}>
      <Glyph name="search" size={16} color={colors.secondaryLabel} weight="medium" />
      <TextInput
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.secondaryLabel}
        accessibilityLabel={accessibilityLabel}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        autoCorrect={false}
        clearButtonMode="never"
        style={[inputText, styles.input, { color: colors.label }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText("")}>
          <Glyph name="clear" size={16} color={colors.placeholder} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { minHeight: size.search, borderRadius: radius.search, borderCurve: "continuous", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  // Text inputs ignore lineHeight well only without it; the field's height sets the line.
  input: { flex: 1, minWidth: 0, paddingVertical: 0 },
});
